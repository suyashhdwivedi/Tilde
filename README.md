# ~tilde

Practice typing with short stories and book excerpts. Pick a target, type at your own pace, and revisit any lesson to see where your speed or accuracy changed. No account is required.

![A timed practice session in the Midnight theme with live speed, accuracy and a virtual keyboard](images/practice.png)

## Try it

Choose a download from **Releases** or [build the app](#build-the-windows-app) from this repository.

- **Windows x64** — Open `Tilde.exe`. The app uses Microsoft Edge WebView2. The executable is unsigned.
- **Browser** — Download `Tilde.html` and open it in a modern browser. The file includes its fonts and works offline.

Choose **Start practicing** or press **Enter** on the welcome screen. The timer starts on your first keystroke. Open **Tune settings** to change the theme, keyboard, sound or background downloads.

| Mode | Practice |
| --- | --- |
| Time | Type for 15, 30, 60 or 120 seconds. |
| Words | Complete 10, 25, 50 or 100 words in connected sentences. |
| Quote | Practice capitalization and punctuation. |
| Zen | Type without a countdown. Press Enter to finish. |

Use **Shift + Enter** for a fresh test. **Retry text** repeats the same passage. Open **History** to compare scores, replay a lesson or export your results as CSV.

<details>
<summary>Welcome screen in the Paper theme</summary>

![Welcome screen with Start practicing and Tune settings](images/welcome.png)

</details>

## Build the Windows app

Clone this repository or extract the source ZIP. Open PowerShell in the folder containing this README. The build uses Node.js 20 or newer and the 64-bit .NET Framework C# compiler on Windows. No npm install, API key, or network connection is needed for a standard build.

```powershell
.\Build.ps1
```

The script creates `outputs\Tilde.exe` and `outputs\Tilde.html`. Close a running copy of the output executable before rebuilding it. The unsigned Windows x64 app uses the Microsoft Edge WebView2 Runtime installed on the computer.

## Build just the browser version

From the same folder on any platform with Node.js, run

```sh
node src/build.cjs
```

Open `outputs/Tilde.html` in a modern browser. It contains the scripts, styles, and fonts. Edit the individual files under `src` and rebuild after changes. The source template `src/index.html` contains placeholders that the build fills in.

## Run the offline checks

```sh
node test.cjs
```

This rebuilds the HTML, checks script syntax and the typing library, and exercises chapter filtering and word counts using an in-memory example. It makes no web requests.

## Find the code

| File under `src` | Purpose |
| --- | --- |
| `index.html`, `*.css` | Screen structure, typography, themes and responsive layout |
| `app.js`, `controls.js` | Preferences, test modes, settings, keyboard controls and sounds |
| `input.js`, `editor.js`, `passage.js` | Physical and virtual keyboard input, editing, caret and text layout |
| `scores.js`, `history.js` | Timer, accuracy, charts, personal bests, saved lessons, retry and CSV export |
| `stories.js`, `reading.js`, `downloads.js` | Built-in stories, book catalog, passage selection and background downloads |
| `build.cjs` | Builds the standalone HTML file |
| `desktop/Tilde.cs`, `desktop/app.manifest` | Windows Forms application and WebView2 host |
| `desktop/package.cjs`, `desktop/build.ps1` | Desktop resources, allowed chapter URLs, icon and compilation |

## Data and connectivity

Practice history and preferences stay on the device. The desktop profile is under `%LOCALAPPDATA%\Tilde\Profile`. Browser storage is separate. The older `typeflow.v1.` keys preserve existing preferences when upgrading.

When **Settings → Fetch new passages** is enabled, the app requests selected Standard Ebooks chapters from `raw.githubusercontent.com` over HTTPS. It sends no typed text, scores, or lesson history. The server receives ordinary network request information. Downloads are enabled by default. The switch stops new requests and keeps saved text available offline. The book list and author credits are in `src/stories.js`.

## Build assets

- The Space Mono fonts and their license are in `src` and `src/OFL.txt`.
- The Windows build uses three Microsoft WebView2 SDK 1.0.4402.50 libraries. The required binaries and their license and notices are included under `src/desktop/sdk`. The installed WebView2 Runtime is separate.
- The build reuses the included `src/desktop/tilde.ico`. To regenerate it after editing the SVG favicon, install Chrome and the optional `playwright-core` package. From the project root run `node src/build.cjs`, then `node src/desktop/package.cjs --refresh-icon`, then rebuild the Windows app.
- Compiling again can change executable metadata. The web bundle and packaged desktop resources can be compared independently.
