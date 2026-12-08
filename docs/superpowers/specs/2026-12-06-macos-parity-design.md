# macOS parity with the Windows app

Date: 2026-12-06. Status: design, not implemented.

The Windows app is the product. The macOS port already builds (`npm run dist:mac`), installs OpenCode, Node, and OmniRoute, and has a POSIX platform layer. A real arm64 Mac has measured `stop()` and 17 unit tests (30 Nov 2026, `docs/SCORECARD.md`). The packaged app has not been measured: DMG, Gatekeeper, Keychain, window.

This design brings a Mac student close to a Windows student. One pull request per slice. A score change in `docs/SCORECARD.md` needs a real Mac run with numbers.

## Decision

Signing is ad-hoc only. `build.mac.identity` becomes `"-"`. No Apple Developer ID, no notarization, no hardened runtime, no entitlements file, no GitHub Actions Mac runner.

Gatekeeper still warns. The user still uses Finder right-click, Open, the same bypass README already documents. An ad-hoc signature changes every build. Screen Recording permission and Keychain items tied to the old signature can ask again after an update. The proof slice records what actually happens. This design does not add a second key store.

## Non-goals

- Notarized or Developer ID distribution.
- A Mac twin of `share/*.cmd`, class-folder Git archives, or PortableGit. `installGit` keeps throwing `PortableGit jen pro Windows`.
- Node version managers (nvm, fnm, asdf, Volta). Homebrew `node` and the app's portable Node stay the supported nodes.
- Linux packaging.

## Current gaps

Evidence is the code, not a new measurement.

| Gap | Windows | macOS now |
| --- | --- | --- |
| Agent `PATH` from Finder | User `PATH`, including rustup | `prefixDevBins` adds only `/opt/homebrew/bin` and `/usr/local/bin` |
| Shell line in the OpenCode prompt | Git Bash path via `sysInfo().shell` | `findGitBash` returns null, so `systemContext` skips the line |
| `look` | `PrintWindow` via `look.ps1`, tool registered on `win32` | Not registered. Prompt says the tool is absent |
| Last app name after `cargo run` | Regex requires `.exe` (`src/guard/index.mjs`) | `cargo` prints no `.exe`, so `look` has no default target |
| Stop app before rebuild | `taskkill` tree on the `.exe` | `open -a` can record the short-lived `open` pid. A path that does not start with `./`, `/`, or `~/` is not an app |
| Autocheck timeout | `taskkill /T /F` | `child.kill('SIGKILL')` on the direct child only |
| Git missing | PortableGit download | Splash text. `/usr/bin/git` stub can still look installed |
| ripgrep | OpenCode fetches `rg.exe` | `ensureRipgrep` runs only on Linux x64. Guard search falls back with no time cap |
| Update | Silent NSIS, or desktop `.exe` swap | Opens the GitHub release page |
| Package | Unsigned exe, SmartScreen warning | `identity: null`, unsigned DMG |

## Slice 1. PATH and shell

`prefixDevBins` in `src/platform.js` also prepends `~/.cargo/bin` when that directory exists. It still prepends Homebrew and `/usr/local/bin` only when those directories exist and are missing from `PATH`. It does not scan version managers.

On darwin, `serveEnv` in `src/opencodeServer.js` sets `SHELL` to `/bin/bash`. `sysInfo` in `src/main.js` reports that path, so `systemContext` in `src/opencode.js` includes the shell line. The agent shell is bash, matching the Windows Git Bash assumption. The prompt does not claim zsh.

Test: extend `test/macos-platform.js` with a fake home that has `~/.cargo/bin` and a Finder-like `PATH` of `/usr/bin:/bin:/usr/sbin:/sbin`. After `prefixDevBins`, `cargo` resolves inside that home. A home without `~/.cargo/bin` does not gain a missing directory.

## Slice 2. `look` on darwin

Windows capture stays `powershell.exe` plus `src/guard/look.ps1`. The tool registers when `opts.look !== false` on `win32` and on `darwin` (`src/guard/index.mjs`). Elsewhere it stays off.

The guard process is OpenCode, not Electron. Capture runs in the Electron main process, which already serves `POST /czek/vision` from `src/race.js`. Add `POST /czek/look` beside it. Implementation lives in a new `src/look-darwin.js`. `race.js` only dispatches. `src/main.js` sets `CZEK_LOOK_URL` the same way it sets `CZEK_VISION_URL`.

Request body: `{ target, pid }`. Response is the same JSON shape `capture()` already parses: `{ file, title, process, width, height, method }` or `{ error, windows }`. `file` is a path the guard chose and sent in the request (`out`). The main process writes the PNG there.

Window choice, pure function, tested without a display:

1. If `pid` is set, that process.
2. Else process name. Strip a trailing `.exe` so a Windows-style target still matches.
3. Else a substring of the window title.

On failure, `windows` lists process names only. It does not list titles of other apps.

Capture uses Electron `desktopCapturer` with `types: ['window']` and a thumbnail at the window size. Method string: `desktopCapturer`. The first call needs the macOS Screen Recording permission. That dialog is the one allowed click. If permission is denied, the route returns `{ error: 'screen recording denied' }` and the tool text tells the user to enable Screen Recording for czek-ai. It does not open System Settings by itself.

`look.mjs` `capture()` on darwin POSTs to `CZEK_LOOK_URL` and does not spawn PowerShell. If that URL is unset, `capture()` returns `{ error: 'look unavailable' }` and does not guess a window. `describe()` stays shared. `LOOK_TIP` in `src/opencode.js` stops saying the tool is absent on Mac.

`lastApp` moves to slice 3 because it parses launch output. Until that lands, `look` still requires `target`.

Tests:

- Picker unit test with a fake window list.
- `test/guard-look.mjs` no longer exits immediately on darwin. It tests the picker and the HTTP contract with a fake server. A live `desktopCapturer` shot is a separate manual check in slice 8, after the one Screen Recording click.

## Slice 3. Unlock before rebuild

In `src/guard/launch.mjs`:

- `findLaunch` treats a command as an app when the token contains a slash or ends with `.app` (`./app`, `/Applications/Foo.app`, `~/Apps/Foo.app`, `target/debug/app`, `../app`). A bare name with no slash (`ls`, `npm`) stays a normal command.
- `open -a` parsing keeps an absolute `.app` path. A leading `/` is not a flag.
- The pid file for `open` is the app that stayed running, not the `open` process that exits. The killer waits until that pid exists, then records it.

`releaseLocks` kills that pid before `cargo build` or a copy. POSIX kill stays `pgrep -P` and `kill -TERM` on the recorded pid.

In `src/guard/index.mjs`, the `cargo run` matcher accepts `` Running `target/debug/name` `` with or without `.exe`. `appName` already strips `.exe`.

`test/guard-launch-posix.mjs` spawns a tiny long-running process, records its pid, and asserts the killer ends it. It also asserts `open -a /Applications/Example.app` keeps `Example.app`. No real GUI app. No click.

## Slice 4. Autocheck tree kill

`src/guard/autocheck.mjs` spawns the check in its own process group on POSIX (`detached: true`, same idea as `spawnDetached`). On timeout it signals the group (`process.kill(-pid, 'SIGKILL')`), then the direct child if the group signal fails. Windows stays `taskkill /T /F`.

Test: a child that spawns a grandchild, both writing a file after the timeout. After the kill, no further writes. Temporary directory only.

## Slice 5. Git and ripgrep

`sysInfo` `has('git')` uses `findSystemGit`, not "any file named git on `PATH`". The `/usr/bin/git` stub is not installed. `ensureGit` on darwin does not download Git. If `findSystemGit` returns null, startup stays on the splash with the existing `splash.gitMacMissing` string and does not start OpenCode. Windows behavior is "Git is present before the agent runs." The Mac equivalent is Command Line Tools or Homebrew git, not a bundled Git.

`ensureRipgrep` downloads a pinned ripgrep build for `darwin-arm64` and `darwin-x64`, with sha256 in `src/installer.js`, into a directory `findRg` already searches. Linux x64 behavior stays. Missing `rg` after a failed download still falls back, and the existing `search-fallback` log line stays.

Tests: `test/macos-platform.js` covers the stub versus a fake Homebrew git. A ripgrep test uses a fake archive and a temporary directory, same isolation as `test/ripgrep-install.js`, and runs on darwin. It does not download during the unit test (`ZDARMA_SKIP_NET=1` style).

## Slice 6. In-app update

`UPDATE_KIND` `mac` stops being notify-only.

Asset choice: if the release has both a `.dmg` and a `.zip`, use the zip. The zip contains `czek-ai.app`. Mounting a DMG is not the update path.

Download rules match setup. `checkWeb` today returns before download when `kind !== 'setup'`, and refuses a file with no SHA-256. The Mac path uses that same refusal. A Mac release without `sha256:` in the notes does not download. `download()` must not delete Mac zips when it cleans old `-setup.exe` files, and must not require the filename to contain `-setup.exe`.

Install is a new helper next to `helperScriptPosix` in `src/devUpdate.js`, not `cmd.exe` and not `installArgs()` (`/S`, `--force-run`). The helper:

1. Waits until the running app pid exits.
2. Unzips into a temporary directory.
3. Clears `com.apple.quarantine` on that new `czek-ai.app` only. It does not change Gatekeeper settings.
4. Replaces the running bundle. The bundle is `process.execPath` walked up from `Contents/MacOS` to the `.app`. The zip must contain exactly one `*.app` at the top level or one directory down. Zero or more than one aborts the swap.
5. Opens the new app with `open`.

`app:upgrade` in `src/main.js` runs this helper for kind `mac` instead of `shell.openExternal`.

`test/upgrade.js` gains a POSIX case. It builds a fake zip with a fake `.app`, points the helper at a temporary bundle, and checks the bundle was replaced and quarantine was cleared on that path only. It does not call GitHub. It does not run on the user's real app.

## Slice 7. Ad-hoc signature

In `package.json`, `build.mac.identity` is `"-"`. `hardenedRuntime` stays unset. No entitlements. No `afterSign`, no `@electron/notarize` call.

`npm run dist:mac` still runs only on a Mac. This slice does not add a workflow.

README states the DMG is ad-hoc signed and Gatekeeper still requires right-click, Open. It does not say the app is notarized.

## Slice 8. Proof on this Mac

Run on the arm64 machine. Temporary profile (`ZDARMA_USER_DATA` and the other `ZDARMA_*` / `XDG_*` rules in `AGENTS.md`). Hidden Electron where the test harness supports it. One human click is allowed for Screen Recording, and one right-click Open for the unsigned DMG. No other dialogs.

Record:

- `dist:mac` produces the arm64 DMG and zip.
- Gatekeeper: `spctl` result and the right-click Open result. Expect a warning.
- First launch from the `.app`: Node, OpenCode, and OmniRoute install under `~/Library/Application Support/czek-ai` of the temporary profile.
- Key wizard stores a key with `safeStorage`. Quit, relaunch the same build, read the key back. Then relaunch a second ad-hoc build and record whether the key still decrypts.
- Agent window opens.
- `look` captures a window the test started, after Screen Recording is granted.
- One in-app update against a local fake release (not production), same helper as slice 6.

Write the numbers into `docs/SCORECARD.md`. Update README lines that say the Mac was never run, only as far as the measurements go. An x64 DMG is produced by the same script and is not claimed as tested unless an x64 Mac runs this list.

## Error handling

- Missing Git: splash, no OpenCode, existing Czech string.
- Screen Recording denied: `look` returns the denial string and the PNG is not invented.
- Update without SHA-256: no download, same error idea as setup (`bez SHA-256`).
- Update hash or size mismatch: delete the partial file, do not swap the app.
- Helper failure: leave the old `.app` in place. The user can still download the DMG from the release page.

## Order

Slices 1 through 8 in that order. Slice 2 can merge before slice 3, with `target` required until slice 3. Slice 7 can merge any time after slice 6's tests use a fake bundle, because ad-hoc identity does not change the helper tests. Slice 8 is last.

## Test rules

No real user profile. No keys in the repo. No `node -e` edits. After any `src/main.js` change, run a start test (`test/app-omni-start.js` or the splash test) so a startup throw is caught. `node --check` is not enough.
