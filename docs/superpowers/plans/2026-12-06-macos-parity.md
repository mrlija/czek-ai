# macOS parity implementation plan

Date: 2026-12-06. Spec: `docs/superpowers/specs/2026-12-06-macos-parity-design.md`.

Do not commit unless the user asks. One pull request per slice, later, when asked. Do not change `docs/SCORECARD.md` until slice 8 has numbers from this Mac.

**Goal:** A Mac student gets the same agent loop as Windows: cargo on `PATH`, bash as the agent shell, `look`, apps unlocked before rebuild, a hard stop when Git is missing, ripgrep for guard search, in-app `.app` replace, and an ad-hoc signed DMG. Gatekeeper still warns.

**Out of scope:** notarization, Developer ID, GitHub Actions, `share/*.cmd` twins, PortableGit, nvm/fnm/asdf/Volta.

**Check after each slice:** the test named in that slice, on a temporary profile. Never the real `~/Library/Application Support/czek-ai`.

---

### Task 1: Finder PATH includes cargo

**Files:** `src/platform.js`, `test/macos-platform.js`

`prefixDevBins` only adds `/opt/homebrew/bin` and `/usr/local/bin`, and only if `statSync` says they exist.

1. Add a failing case in `test/macos-platform.js`. Temp dir `home/.cargo/bin`. `env` is `{ PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home }`. Expect `HOME/.cargo/bin` at the front of `PATH`. A home with no `.cargo/bin` must not insert a missing path.
2. Change `prefixDevBins` so the cargo directory is `path.join(env.HOME || os.homedir(), '.cargo', 'bin')`, same existence check as Homebrew. Prepend order: cargo, then Homebrew, then `/usr/local/bin`, then the original `PATH`.
3. Run `node test/macos-platform.js`.

### Task 2: Agent shell is bash

**Files:** `src/opencodeServer.js`, `src/main.js` (`sysInfo`), `test/oc-system.js`

`serveEnv` sets `SHELL` only on Windows. `sysInfo` sets `shell: findGitBash()`, which is null on darwin, and the cache returns early only when `shell` is set. `systemContext` then skips the shell line.

1. In `serveEnv`, when `process.platform === 'darwin'` and `SHELL` is empty, set `SHELL` to `/bin/bash`. Do not override a `SHELL` the caller already set.
2. In `sysInfo`, on darwin set `shell` to `/bin/bash` (the same path `serveEnv` writes).
3. Extend `test/oc-system.js` so a darwin `sysInfo` shape includes that bash path. The existing fixture that forces a Windows `bash.exe` path can stay for the Windows branch.
4. Run `node test/oc-system.js` and `node test/macos-platform.js`.

### Task 3: `look` picker and route

**Files:** create `src/look-darwin.js`, `test/look-darwin.js`. Modify `src/race.js`, `src/main.js`, `src/guard/look.mjs`, `src/guard/index.mjs`, `src/opencode.js`.

Windows capture stays `powershell.exe` + `src/guard/look.ps1`.

1. `src/look-darwin.js` exports `pickWindow(sources, { target, pid })`.
   - `pid` wins.
   - Else process name, with a trailing `.exe` stripped.
   - Else window-title substring.
   - No match returns `{ error: 'not found', windows: [process names only] }`. No foreign titles.
2. `test/look-darwin.js` feeds a fake source list. Assert pid, name, title, `.exe` strip, and that a miss lists process names only.
3. `race.js` already handles `POST /czek/vision` via `o.vision`. Add `POST /czek/look` the same way: read JSON `{ target, pid, out }`, call `o.look`, return its JSON. If `o.look` is missing, `501`.
4. `main.js` sets `CZEK_LOOK_URL` to `raceUrl + '/czek/look'` next to the existing `CZEK_VISION_URL` line. Pass `o.look` from main into the race server. The handler uses Electron `desktopCapturer` (`types: ['window']`, thumbnail at the window size), writes the PNG to `out`, and returns `{ file, title, process, width, height, method: 'desktopCapturer' }`. Permission denied returns `{ error: 'screen recording denied' }`. Put the Electron call in `look-darwin.js` behind an injected `listWindows` so the unit test never opens a window.
5. `look.mjs` `capture()`: on darwin, POST to `CZEK_LOOK_URL`. If the URL is unset, return `{ error: 'look unavailable' }`. Do not spawn PowerShell. `describe()` stays shared.
6. `guard/index.mjs`: register `look` when `opts.look !== false` and platform is `win32` or `darwin`.
7. `opencode.js` `LOOK_TIP`: on darwin, say the tool exists. Keep the Windows tip.
8. Run `node test/look-darwin.js`. `node test/guard-look.mjs` must still skip live PowerShell off Windows. Add a darwin branch there that hits a fake `/czek/look` server, not `desktopCapturer`.
9. `node --check` is not enough for `main.js`. After the route is wired, run `APP_EXE=none node test/app-omni-start.js` only if that test is already the repo's start check and it does not need a click. If it would open a window, skip it and say so.

### Task 4: Which command is an app

**Files:** `src/guard/launch.mjs`, `test/guard-launch-posix.mjs`

`findLaunch` treats a non-Windows app as `.app` or a token matching `/^[.~]?\//`. `open` then drops every token matching `/^[-/]/`, so `/Applications/Foo.app` is thrown away as a flag.

1. Failing asserts in `test/guard-launch-posix.mjs`:
   - `target/debug/app` is a launch, exe is that path.
   - `../app` is a launch.
   - `ls` and `npm run build` are not.
   - `open -a /Applications/Example.app` keeps exe ending in `Example.app`.
2. App rule: token contains a slash or ends with `.app`. Bare name with no slash is not an app.
3. Flag rule under `open`: shift `-a`, `--foo`, and Windows `/flag` only. Do not shift a token that contains a slash.
4. Run `node test/guard-launch-posix.mjs` and `node test/guard-launch.mjs` (the Windows corpus still runs here via `ZDARMA_GUARD_WIN=1`).

### Task 5: `open` records the app pid, and cargo names the binary

**Files:** `src/guard/launch.mjs` (`backgroundize`), `src/guard/index.mjs`, `test/guard-launch-posix.mjs`

Today the pid file stores `$!` of the background shell. `open` exits immediately, the script deletes the pid file, and `releaseLocks` has nothing to kill. `lastApp` only matches `` Running `...exe` ``.

1. When the launch command is `open`, the generated script writes the pid of the app that stays up, not the `open` process. Poll for a few seconds. If no pid appears, leave no pid file (do not kill a random process later).
2. Spawn test: a small node process that sleeps, started the way `backgroundize` starts a long command. Assert the killer script ends it and it does not keep writing. Use a temp dir. Do not launch a GUI app.
3. In `guard/index.mjs`, change the cargo matcher to `` /Running `([^`]+)/ ``. `appName` already strips `.exe`. Add a unit-level assert if `appName` is not exported: a one-line extract of the regex in the test file is enough, same pattern the guard uses.
4. Run `node test/guard-launch-posix.mjs`.

### Task 6: Autocheck kills the process group

**Files:** `src/guard/autocheck.mjs`, `test/guard-autocheck.mjs`

Timeout on POSIX calls `child.kill('SIGKILL')`, which does not kill grandchildren.

1. Spawn `runCheck` with `detached: true` on POSIX so the child is its own group. On timeout, `process.kill(-child.pid, 'SIGKILL')`, then `child.kill('SIGKILL')` if the group signal throws. Windows stays `taskkill /pid /T /F`.
2. Test: child spawns a grandchild; both append to a file every 100 ms. Timeout is short. After the kill, wait 400 ms. The file must not grow. Temp directory only.
3. Run `node test/guard-autocheck.mjs`.

### Task 7: Missing Git blocks the agent

**Files:** `src/main.js` (`sysInfo`, the `whenReady` path around `toolsReady`), `test/macos-platform.js`

`ensureGit` on darwin already returns false and sets `splash.gitMacMissing`. `whenReady` still reaches `openMain()`. `sysInfo` `has('git')` is true for any `git` on `PATH`, including `/usr/bin/git` with no Command Line Tools.

1. `tools` on darwin includes `git` only when `findSystemGit()` returns a path. Other tool names stay on `has()`.
2. After `await toolsReady`, if darwin and Git was not found, return before `openMain()`. Also skip the `toolsReady.then` calls that start the agent browser and remote skills in that case.
3. Test the `has` decision with injected `findSystemGit` (the file already injects it for the stub). Do not click the Command Line Tools dialog. Do not run `/usr/bin/git`.
4. Run `node test/macos-platform.js`.

### Task 8: ripgrep for darwin

**Files:** `src/installer.js` (`RG`, `ensureRipgrep`), new `test/ripgrep-darwin.js` or an extension of `test/ripgrep-install.js`

`ensureRipgrep` returns null unless Linux x64. Guard search then has no time cap.

1. Add `darwinArm64Url`, `darwinX64Url`, and sha256 fields on `RG` for ripgrep `15.1.0`. Asset names: `ripgrep-15.1.0-aarch64-apple-darwin.tar.gz` and `ripgrep-15.1.0-x86_64-apple-darwin.tar.gz` from the same GitHub release as `linuxUrl`. Copy sha256 from the published `.sha256` file in the same change. Do not invent a hash.
2. `ensureRipgrep`: if `found`, return it. If darwin arm64 or x64, download, `untarFile` the `rg` member, write `target` mode `0o755`, check `rg --version` starts with `ripgrep 15.1.0`. Any other platform keeps the current early return.
3. Unit test uses a fake tar and `ZDARMA_SKIP_NET` / an injected fetch, same style as `test/ripgrep-install.js`. It must not hit the network. Assert the bytes land in `XDG_CACHE_HOME/opencode/bin/rg`.
4. Run that test.

### Task 9: Replace the `.app` from a zip

**Files:** `src/releaseUpdate.js`, `src/devUpdate.js` (helper next to `helperScriptPosix`), `src/main.js` (`app:upgrade`), `test/upgrade.js`

Mac updates only call `shell.openExternal`. `download()` deletes files matching `-setup.exe`. `checkWeb` refuses a setup file with no SHA-256 and returns early when `kind !== 'setup'`.

1. Prefer a `.zip` over a `.dmg` when both exist (`ASSET.mac` is `/\.(dmg|zip)$/i` and `find` returns the first hit).
2. Mac download uses the setup rule: no SHA-256 means no download. Size or hash mismatch deletes the file and does not swap. Cleanup must not require the name `-setup.exe`.
3. Helper script, `/bin/sh`, detached:
   - wait until the app pid exits
   - unzip to a temp dir
   - require exactly one `*.app` at the top or one level down; otherwise exit non-zero and leave the old app
   - `xattr -dr com.apple.quarantine` on that new app only
   - replace the running bundle: `process.execPath` walked up from `Contents/MacOS` to the `.app`
   - `open` the new app
4. `app:upgrade`: for `UPDATE_KIND === 'mac'` and a downloaded zip, spawn that helper and quit. Do not use `cmd.exe`. Linux and the "no file yet" case still open the release page.
5. `test/upgrade.js` today exits off Windows. Add a POSIX case that does not exit the whole file before the Mac asserts. Fake zip, temp bundle, no GitHub. Assert the bundle bytes changed and quarantine was cleared only on the new app path.
6. Run `node test/upgrade.js`.

### Task 10: Ad-hoc signature

**Files:** `package.json` (`build.mac.identity`), `README.md` macOS section

1. Set `build.mac.identity` from `null` to `"-"`. Do not set `hardenedRuntime`. Do not add entitlements, `afterSign`, or `@electron/notarize`.
2. README: the DMG is ad-hoc signed. Gatekeeper still requires right-click, Open. Do not say notarized. Do not claim a real Mac run until task 11.
3. `npm run dist:mac` only on a Mac, and only when task 11 starts. This task does not need a full DMG if `node test/macos-platform.js` already asserts the identity field. Add that assert.

### Task 11: Measure the packaged app

No score change before this. Temporary profile. Hidden Electron where the harness allows it. Allowed clicks: one right-click Open, one Screen Recording prompt. Nothing else.

Record in `docs/SCORECARD.md`, then fix only the README lines the numbers make false (the "never run on a real Mac" lines):

- arm64 DMG and zip exist
- `spctl` result and the right-click Open result (expect a warning)
- first launch installs Node, OpenCode, OmniRoute under the temporary profile
- wizard key survives quit and relaunch of the same build
- second ad-hoc build: write whether the key still decrypts
- agent window opens
- `look` returns a PNG after Screen Recording is granted
- in-app update against a local fake release, not GitHub production

An x64 DMG from the same script is not "tested" unless an x64 Mac runs this list.

---

## Order

Tasks 1–11 in order. Task 3 can land before task 5; until task 5, `look` needs an explicit `target`. Task 10 can land any time after task 9's fake-zip test. Task 11 is last.

## Risks

- Ad-hoc signature changes every build. Screen Recording and Keychain may prompt again. Task 11 writes the fact. No second key store.
- `desktopCapturer` needs Screen Recording. Unit tests use a fake list. The live shot is task 11.
- `open` pid polling can miss a slow app. No pid file means `releaseLocks` does not kill a stranger.
- Blocking `openMain()` when Git is missing is a behavior change. Splash already explains `xcode-select --install` or Homebrew.
