# ~tilde for Windows

Practice typing with short stories and book excerpts. Pick a target, type at your own pace, and revisit a recorded lesson to see where your speed or accuracy changed. No account is required.

![A timed practice session in the Midnight theme with live speed, accuracy and a virtual keyboard](images/practice.png)

This repository contains the Windows app and its shared typing interface. The [hosted version](https://typetilde.pages.dev/) is maintained separately.

## Typing coach

After a built-in lesson, review missed letter pairs, capitals or punctuation. Practice the suggested target or pick another, then try a fresh passage to see how you did. Coaching counts stay on this device. Custom passages are excluded.

## Accounts and privacy

Guest practice starts in memory. Choose **Privacy & data** to remember practice or clear this profile. Google sign-in alone leaves sync off. Adults can enable sync separately on each device. This downloads cloud history and uploads new recorded lessons. Pausing cancels queued uploads. Lessons completed while paused stay local.

Use v2.0.2 or newer on every device before enabling sync. Older versions cannot upload. Local records from older versions remain available when you enable storage. Export before clearing data. See [account setup](ACCOUNTS.md), [privacy](https://typetilde.pages.dev/privacy) and [terms](https://typetilde.pages.dev/terms).

## Practice studio

Open **Practice studio** below the main button. Choose a source, review the passage and press **Ctrl + Enter** to start. Use the tilde logo or **End practice** to leave. Starting a studio exercise replaces a paused test.

- **Drills** combines numbers, punctuation, capitals, letter pairs and code symbols. Use Shuffle for another example. **Save as** stores up to 12 named combinations for this session, or on this device if Remember practice is enabled. Only the preset name and drill options are saved. A local profile export includes those settings.
- **Weak pairs** offers 14 common pairs. Automatic selection uses the second letter of expected pairs in standard practice from the current session, with at least 12 opportunities and three misses. Without enough evidence, shuffle among common pairs or choose one directly.
- **Your text** accepts pasted passages and plain UTF-8 .txt files up to 100 KiB. The preview shows the printable English keyboard characters you will type. Curly quotes, long dashes, ellipses and whitespace are simplified. Tokens longer than 12 characters are split for narrow screens. Other unsupported characters and binary files are rejected. Finishing or leaving clears the passage from Tilde. Your original file and clipboard stay under your control.
- **Paced test** uses a regular mode with a WPM or accuracy goal. Set a speed or select an existing best for that mode and length. The centre mark represents your target. The dot moves right when you are ahead. Five matching characters count as a word.

Studio runs, retries and history replays show results without creating a new history entry, exportable lesson, cloud upload or personal best. Custom results exclude text, mistake excerpts and retry.


![Practice studio with the Exam answers preset](images/studio.png)

## Typing coach

After a lesson, select a letter on the keyboard to see how often you typed it correctly. Underlines mark missed letters. The coach picks up to three letters and offers a short practice passage. Restart returns to your usual mode.

Open **History → Practice insights** for the calendar, streak and combined letter accuracy. Filters apply to these totals. Switch the graph between speed and accuracy after two lessons. The streak includes yesterday if you have yet to practice today.

Letter counts include corrected attempts and case errors. Skipped letters, extra characters, spaces and punctuation are excluded from the map. Older lessons still count toward trends and streaks. Letter counts start with v2.0. No keystroke log is stored.

## Try it

[Download Tilde for Windows](https://github.com/suyashhdwivedi/Tilde/releases/latest/download/Tilde.exe) or [build the app](#build-the-windows-app) from this repository.

- **Windows x64** — Open `Tilde.exe`. The app uses Microsoft Edge WebView2. The executable is unsigned. To check your download, compare the output of `Get-FileHash .\Tilde.exe -Algorithm SHA256` with [SHA256SUMS.txt](https://github.com/suyashhdwivedi/Tilde/releases/latest/download/SHA256SUMS.txt).
- **Web** — [Practice in your browser](https://typetilde.pages.dev/).

Choose **Start practicing** or press **Enter** on the welcome screen. The timer starts on your first keystroke. Choose a test with the arrow beside Start. Open **Settings** to preview palettes or adjust type size, spacing, caret, keyboard, live statistics, sound, motion and optional background downloads. Use Focus mode for a quieter practice screen. Select the logo to go home and resume later in the same session.

| Mode | Practice |
| --- | --- |
| Time | Type for 15, 30, 60 or 120 seconds. |
| Words | Complete 10, 25, 50 or 100 words in connected sentences. |
| Quote | Practice capitalization and punctuation. |
| Zen | Type without a countdown. Press Enter to finish. |

Select **123** on the on-screen keyboard for numbers and punctuation, **#+=** for more symbols and **ABC** for letters. Tap Shift to capitalize the next letter.

Use **Shift + Enter** for a fresh test. **Retry text** repeats the same passage. Open **History** to compare scores, replay a lesson or export your results as CSV.

<details>
<summary>Welcome screen in the Paper theme</summary>

![Welcome screen with Start practicing and Settings](images/welcome.png)

</details>

## Build the Windows app

Clone this repository or extract the source ZIP. Open PowerShell in the folder containing this README. The build uses Node.js 22 or newer and the 64-bit .NET Framework C# compiler on Windows. No npm install, API key, or network connection is needed for a standard build.

```powershell
.\Build.ps1
```

The script creates `outputs\Tilde.exe` and its local interface in `outputs\Tilde.html`. Close a running copy of the output executable before rebuilding it. The unsigned Windows x64 app uses the Microsoft Edge WebView2 Runtime installed on the computer.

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
| `coach.js` | Letter counts, targeted passages, heatmaps, calendar and streaks |
| `scores.js`, `history.js` | Timer, accuracy, charts, personal bests, saved lessons, retry and CSV export |
| `stories.js`, `reading.js`, `downloads.js` | Built-in stories, book catalog, passage selection and background downloads |
| `build.cjs` | Builds the standalone HTML file |
| `desktop/Tilde.cs`, `desktop/app.manifest` | Windows Forms application and WebView2 host |
| `desktop/package.cjs`, `desktop/build.ps1` | Desktop resources, allowed chapter URLs, icon and compilation |

## Data and connectivity

Guest history and preferences stay on the device. Only newly queued lessons sync to Supabase after the adult opt-in. The desktop profile is under `%LOCALAPPDATA%\Tilde\Profile`. Browser storage is separate. The older `typeflow.v1.` keys preserve existing preferences when upgrading.

When **Settings → Fetch new passages** is enabled, the app requests selected Standard Ebooks chapters from `raw.githubusercontent.com` over HTTPS. It sends no typed text, scores, or lesson history. The server receives ordinary network request information. Downloads start off. The switch stops new requests and keeps saved text available offline. The book list and author credits are in `src/stories.js`.

## Optional integration tests

Install Chrome and run the following after building on Windows. These tests use mocked authentication and disposable local PostgreSQL. They never need a real account.

```powershell
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.66.0 @electric-sql/pglite@0.6.4
node auth-test.cjs
node typing-test.cjs
node practice-test.cjs
node database-test.cjs
```

## Build assets

- The Space Mono fonts and their license are in `src` and `src/OFL.txt`.
- The Windows build uses three Microsoft WebView2 SDK 1.0.4402.50 libraries. The required binaries and their license and notices are included under `src/desktop/sdk`. The installed WebView2 Runtime is separate.
- The build reuses the included `src/desktop/tilde.ico`. To regenerate it after editing the SVG favicon, install Chrome and the optional `playwright-core` package. From the project root run `node src/build.cjs`, then `node src/desktop/package.cjs --refresh-icon`, then rebuild the Windows app.
- Compiling again can change executable metadata. The local HTML and packaged desktop resources can be compared independently.

## Author

Developed by [Suyash Dwivedi](https://github.com/suyashhdwivedi).

## License

This project is licensed under the [MIT License](LICENSE).

If you find ~tilde useful or build something with it,
a mention or a star on GitHub is always appreciated.
