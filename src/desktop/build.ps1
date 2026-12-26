$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
node package.cjs
if ($LASTEXITCODE -ne 0){ throw 'Could not prepare resources.' }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$parameters = @(
  '/nologo','/target:winexe','/optimize+','/debug-','/platform:x64','/codepage:65001',
  '/win32icon:tilde.ico','/win32manifest:app.manifest','/out:Tilde.exe',
  '/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Core.dll','/r:System.Web.dll','/resource:Project.txt,Project.txt','/resource:Policy.txt,Policy.txt',
  '/r:sdk\lib\net462\Microsoft.Web.WebView2.Core.dll',
  '/r:sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll',
  '/resource:sdk\lib\net462\Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll',
  '/resource:sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll,Microsoft.Web.WebView2.WinForms.dll',
  '/resource:sdk\build\native\x64\WebView2Loader.dll,WebView2Loader.dll',
  '/resource:desktop.html,Tilde.html','/resource:Notices.txt,Notices.txt',
  '/resource:Chapters.txt,Chapters.txt','/resource:tilde.ico,tilde.ico','Tilde.cs'
)
& $compiler @parameters
if ($LASTEXITCODE -ne 0){ throw 'Compilation failed.' }
Get-Item -LiteralPath '.\Tilde.exe' | Select-Object Name, Length
