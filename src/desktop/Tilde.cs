using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("~tilde")]
[assembly: AssemblyDescription("~tilde typing practice")]
[assembly: AssemblyCompany("Tilde")]
[assembly: AssemblyProduct("~tilde")]
[assembly: AssemblyVersion("2.3.0.0")]
[assembly: AssemblyFileVersion("2.3.0.0")]
[assembly: AssemblyInformationalVersion("2.3.0")]

internal static class Program
{
    static readonly Dictionary<string,Assembly> assemblies = new Dictionary<string,Assembly>(StringComparer.OrdinalIgnoreCase);
    public static byte[] Read(string resource)
    {
        using (Stream stream = typeof(Program).Assembly.GetManifestResourceStream(resource))
        using (var copy = new MemoryStream())
        {
            if (stream == null) throw new FileNotFoundException("Missing built-in resource",resource);
            stream.CopyTo(copy);
            return copy.ToArray();
        }
    }

    // A fixed, per-user folder keeps the desktop profile across upgrades.
    static void Materialize(string directory, string name)
    {
        byte[] data = Read(name);
        string path = Path.Combine(directory,name);
        if (File.Exists(path) && File.ReadAllBytes(path).SequenceEqual(data)) return;
        string staging = path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try
        {
            File.WriteAllBytes(staging,data);
            if (File.Exists(path)) File.Replace(staging,path,null);
            else File.Move(staging,path);
        }
        catch (IOException)
        {
            if (!File.Exists(path) || !File.ReadAllBytes(path).SequenceEqual(data)) throw;
        }
        finally { if (File.Exists(staging)) File.Delete(staging); }
    }

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            string baseFolder = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (String.IsNullOrWhiteSpace(baseFolder) || !Path.IsPathRooted(baseFolder))
                baseFolder = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string root = Path.Combine(baseFolder,"Tilde");
            string runtime = Path.Combine(root,"Runtime","1.0.4402.50");
            Directory.CreateDirectory(runtime);
            Materialize(runtime,"WebView2Loader.dll");
            Materialize(root,"Notices.txt");
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender,ResolveEventArgs e) {
                Assembly found;
                assemblies.TryGetValue(new AssemblyName(e.Name).Name,out found);
                return found;
            };
            foreach(string name in new[]{"Microsoft.Web.WebView2.Core","Microsoft.Web.WebView2.WinForms"})
                assemblies[name] = Assembly.Load(Read(name+".dll"));
            Run(runtime,Path.Combine(root,"Profile"));
        }
        catch(Exception ex)
        {
            MessageBox.Show("~tilde could not start.\n\n"+ex.GetBaseException().Message,"~tilde",MessageBoxButtons.OK,MessageBoxIcon.Error);
        }
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run(string runtime,string profile)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(runtime);
        using (var window = new TildeWindow(profile)) Application.Run(window);
    }
}

internal sealed class TildeWindow : Form
{
    const string AppUrl = "https://tilde.invalid/";
    static readonly HashSet<string> Books = new HashSet<string>(
        System.Text.Encoding.UTF8.GetString(Program.Read("Chapters.txt")).Split(
            new[] {'\r','\n'},StringSplitOptions.RemoveEmptyEntries),StringComparer.Ordinal);
    readonly string profile;
    readonly byte[] app = Program.Read("Tilde.html");
    readonly WebView2 web = new WebView2();
    CoreWebView2Environment environment;
    bool closing;
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
    public TildeWindow(string directory)
    {
        profile = directory;
        Text = "~tilde";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.None;
        BackColor = Color.FromArgb(247,244,238);
        Rectangle work = Screen.PrimaryScreen.WorkingArea;
        double scale;
        using (var graphics = Graphics.FromHwnd(IntPtr.Zero)) scale = graphics.DpiX / 96.0;
        MinimumSize = new Size((int)Math.Min(work.Width,380*scale),(int)Math.Min(work.Height,370*scale));
        ClientSize = new Size((int)Math.Min(1440*scale, work.Width*.90),(int)Math.Min(900*scale,work.Height*.86));
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);
    }
    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try
        {
            environment = await CoreWebView2Environment.CreateAsync(null,profile);
            if (closing) return;
            await web.EnsureCoreWebView2Async(environment);
            if (closing) return;
            var view = web.CoreWebView2;
            var settings = view.Settings;
            settings.AreDevToolsEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.AreHostObjectsAllowed = false;
            view.FrameNavigationStarting += (s,a) => a.Cancel = true;
            view.NewWindowRequested += (s,a) => a.Handled = true;
            view.PermissionRequested += (s,a) => a.State = CoreWebView2PermissionState.Deny;
            view.NavigationStarting += (s,a) => { if (a.Uri != AppUrl) a.Cancel = true; };
            // Serve the embedded page from memory. No server, sockets, or local HTML path.
            view.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            view.WebResourceRequested += Resource;
            view.WebMessageReceived += Theme;
            view.DownloadStarting += (s,a) => a.Cancel = true;
            view.NavigationCompleted += (s,a) => {
                if (a.IsSuccess && !closing) web.Focus();
            };
            view.Navigate(AppUrl);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            Fail("The Microsoft Edge WebView2 Runtime is required. Install it from Microsoft, then open ~tilde again.");
        }
        catch (Exception ex)
        {
            Fail("Could not open the practice window.\n\n"+ex.GetBaseException().Message);
        }
    }
    void Fail(string reason)
    {
        if (closing) return;
        MessageBox.Show(this,reason,Text,MessageBoxButtons.OK,MessageBoxIcon.Warning);
        Close();
    }
    void Resource(object sender,CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (e.Request.Uri == AppUrl)
        {
            string headers = "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n" +
                "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: "+Policy+"\r\n";
            e.Response = environment.CreateWebResourceResponse(new MemoryStream(app,false),200,"OK",headers);
        }
        else if(Project.Length>0 && (e.Request.Method=="GET" || e.Request.Method=="POST" || e.Request.Method=="OPTIONS") && (e.Request.Uri.StartsWith(Project+"/auth/v1/",StringComparison.Ordinal) ||
                e.Request.Uri.Split('?')[0]==Project+"/rest/v1/tilde_lessons" ||
                e.Request.Uri.Split('?')[0]==Project+"/rest/v1/rpc/tilde_privacy"  ) &&
                (e.Request.Method=="OPTIONS" || e.ResourceContext==CoreWebView2WebResourceContext.Fetch ||
                 e.ResourceContext==CoreWebView2WebResourceContext.XmlHttpRequest))return;
        else if (e.Request.Method == "GET" &&
                 (e.ResourceContext == CoreWebView2WebResourceContext.Fetch ||
                  e.ResourceContext == CoreWebView2WebResourceContext.XmlHttpRequest) &&
                 Books.Contains(e.Request.Uri))
        {
            return;
        }
        else if (!e.Request.Uri.StartsWith("blob:"+AppUrl,StringComparison.Ordinal) && !e.Request.Uri.StartsWith("data:",StringComparison.Ordinal))
            e.Response = environment.CreateWebResourceResponse(null,404,"Not Found","Content-Type: text/plain");
    }
    static readonly string Policy = System.Text.Encoding.UTF8.GetString(Program.Read("Policy.txt"));
    static readonly string Project = System.Text.Encoding.UTF8.GetString(Program.Read("Project.txt")).Trim();
    const string Callback = "http://127.0.0.1:47853/tilde/";
    System.Net.Sockets.TcpListener pendingLogin;
    // A short-lived, loopback-only callback receives a one-time PKCE code.
    // The verifier never leaves the WebView until the SDK exchanges the code.
    async void Google(string url)
    {
        Uri uri;
        if (Project.Length == 0 || !Uri.TryCreate(url, UriKind.Absolute, out uri) ||
            !url.StartsWith(Project+"/auth/v1/authorize?",StringComparison.Ordinal) ||
            uri.GetLeftPart(UriPartial.Path)!=Project+"/auth/v1/authorize" ||
            uri.UserInfo.Length!=0 || uri.Fragment.Length!=0) return;
        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
        if (query.Count!=4 || query["provider"]!="google" || query["redirect_to"]!=Callback ||
            !System.Text.RegularExpressions.Regex.IsMatch(query["code_challenge"]??"", @"\A[A-Za-z0-9_-]{43}\z") ||
            !String.Equals(query["code_challenge_method"],"s256",StringComparison.OrdinalIgnoreCase)) return;
        if(pendingLogin!=null)pendingLogin.Stop();
        var listener = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback,47853);
        pendingLogin = listener;
        string code = "";
        try {
            listener.ExclusiveAddressUse=true;
            listener.Start(2);
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});
            var timeout=Task.Delay(180000);
            while(!closing && !timeout.IsCompleted) {
                var wait=listener.AcceptTcpClientAsync();
                if(await Task.WhenAny(wait,timeout)!=wait)break;
                using(var socket=await wait)
                using(var stream=socket.GetStream()) {
                    var buffer=new byte[8192];
                    int size=0;
                    var limit=Task.Delay(3000);
                    string request="";
                    while(size<buffer.Length && !request.Contains("\r\n\r\n")) {
                        var read=stream.ReadAsync(buffer,size,buffer.Length-size);
                        if(await Task.WhenAny(read,limit)!=read)break;
                        int n=await read;
                        if(n==0)break;
                        size+=n;
                        request=System.Text.Encoding.ASCII.GetString(buffer,0,size);
                    }
                    if (!request.EndsWith("\r\n\r\n",StringComparison.Ordinal) ||
                        !request.StartsWith("GET /tilde/?",StringComparison.Ordinal) ||
                        request.IndexOf("\r\nHost: 127.0.0.1:47853\r\n",StringComparison.OrdinalIgnoreCase)<0)continue;
                    var fields=System.Web.HttpUtility.ParseQueryString(request.Split(' ')[1].Substring(8));
                    if(fields["code"]!=null && fields["error"]!=null)continue;
                    var value=fields["code"]??"";
                    if(System.Text.RegularExpressions.Regex.IsMatch(value,@"\A[a-zA-Z0-9_-]{16,256}\z"))code=value;
                    else if(fields["error"]==null)continue;
                    var reply=System.Text.Encoding.UTF8.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\nReturn to ~tilde to finish signing in. You can close this tab.");
                    await stream.WriteAsync(reply,0,reply.Length);
                    break;
                }
            }
        } catch (Exception) { code=""; }
        finally {
            listener.Stop();
            if(pendingLogin==listener){
                pendingLogin=null;
                if(!closing && web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsString("oauth:"+code);
            }
        }
    }

    void Theme(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (closing || e.Source != AppUrl) return;
        string theme;
        try {theme = e.TryGetWebMessageAsString();} catch {return;}
        if (String.IsNullOrEmpty(theme)) return;
        if (theme=="cancel-google") {
            var old=pendingLogin;
            pendingLogin=null;
            if(old!=null)old.Stop();
            return;
        }
        if (theme.StartsWith("google:",StringComparison.Ordinal)) { Google(theme.Substring(7)); return; }
        if (theme.StartsWith("json:{",StringComparison.Ordinal))
        {
            BeginInvoke((Action)delegate { if (!closing) SaveExport(theme.Substring(5),true); });
            return;
        }
        if (theme.StartsWith("csv:\"Completed (UTC)\",\"Mode\",",StringComparison.Ordinal))
        {
            string csv = theme.Substring(4);
            BeginInvoke((Action)delegate { if (!closing) SaveExport(csv); });
            return;
        }
        int rgb;
        switch(theme)
        {
            case "paper": rgb=0xf7f4ee;break;
            case "blue": rgb=0xe4eaee;break;
            case "rose": rgb=0xf3e6e5;break;
            case "charcoal": rgb=0x2e2c28;break;
            case "midnight": rgb=0x192430;break;
            case "mulberry": rgb=0x30212d;break;
            case "ink": rgb=0x08090b;break;
            default: return;
        }
        Color bg = Color.FromArgb((rgb>>16)&255,(rgb>>8)&255,rgb&255);
        BackColor = bg;
        web.DefaultBackgroundColor = bg;
        int dark = bg.GetBrightness()<.5f ? 1 : 0;
        int caption = ColorTranslator.ToWin32(bg);
        int text = ColorTranslator.ToWin32(dark==1? Color.FromArgb(246,238,230) : Color.FromArgb(43,43,40));
        DwmSetWindowAttribute(Handle,20,ref dark,4);
        DwmSetWindowAttribute(Handle,35,ref caption,4);
        DwmSetWindowAttribute(Handle,36,ref text,4);
    }
    void SaveExport(string csv,bool json=false)
    {
        using (var dialog = new SaveFileDialog())
        {
            string extension = json ? "json" : "csv";
            dialog.FileName = "tilde-practice-"+DateTime.Now.ToString("yyyy-MM-dd")+"."+extension;
            dialog.Filter = json ? "JSON file (*.json)|*.json" : "CSV file (*.csv)|*.csv";
            dialog.Title = "Export practice history";
            dialog.DefaultExt = extension;
            dialog.AddExtension = true;
            dialog.OverwritePrompt = true;
            dialog.RestoreDirectory = true;
            if (dialog.ShowDialog(this) != DialogResult.OK) return;
            if (!String.Equals(Path.GetExtension(dialog.FileName),"."+extension,StringComparison.OrdinalIgnoreCase))
            {
                MessageBox.Show(this,"Use a ."+extension+" filename for this export.",Text,MessageBoxButtons.OK,MessageBoxIcon.Information);
                return;
            }
            try { File.WriteAllText(dialog.FileName,csv,new System.Text.UTF8Encoding(true)); }
            catch (Exception ex)
            {
                MessageBox.Show(this,"The export could not be saved.\n\n"+ex.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Warning);
            }
        }
    }
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (!e.Cancel) { closing = true; if(pendingLogin!=null)pendingLogin.Stop(); }
    }
}
