# Checkpoint 2026-12-06

Resume from this file plus `docs/superpowers/plans/2026-12-06-macos-parity.md`. Work is uncommitted on `main`. Do not commit unless asked. Do not edit `docs/SCORECARD.md` before task 11 has numbers from this Mac.

Historical checkpoint. The parity implementation continued in the 26 December plan. Do not resume the stopped agent.

## Done in the working tree

Code for tasks 1–10 is present. No files changed in the 2026-12-08 re-run.

1. `prefixDevBins` prepends `HOME/.cargo/bin` when that directory exists, then Homebrew, then `/usr/local/bin`.
2. Darwin `serveEnv` sets empty `SHELL` to `/bin/bash`. `sysInfo` reports that path. `toolIncluded` is exported from `src/opencodeServer.js`.
3. `src/look-darwin.js`, `POST /czek/look` in `src/race.js`, `CZEK_LOOK_URL`, `o.look` from `main.js`, darwin branch in `src/guard/look.mjs`, `look` registered on win32 and darwin, darwin `LOOK_TIP`.
4–5. Slash or `.app` is an app. `open` does not treat a path as a flag. Cargo matcher is `` /Running `([^`]+)/ ``.
6. POSIX autocheck uses a process group and `process.kill(-child.pid, 'SIGKILL')`.
7. Darwin `git` is in `tools` only when `findSystemGit()` returns a path. Missing Git returns before `openMain()` and skips agent-browser and remote skills.
8. Ripgrep 15.1.0 darwin arm64 and x64. Hashes from the official `.sha256` files. `node test/ripgrep-darwin.js` passed. `node test/ripgrep-install.js` skipped off Linux x64.
9. Zip preferred over dmg. Helper in `src/devUpdate.js` waits, unzips, clears quarantine on the new app only, replaces the bundle, opens it. `app:upgrade` spawns that helper for kind `mac`.
10. `package.json` `build.mac.identity` is `"-"`. README says ad-hoc signed, Gatekeeper still needs right-click Open. No `dist:mac` run.

## Tests on 2026-12-08

Passed: `macos-platform`, `look-darwin`, `guard-look`, `guard-launch-posix`, `guard-launch`, `guard-autocheck`, `ripgrep-darwin`, `upgrade`, `release-update`.

`node test/oc-system.js` fails on Homebrew OpenCode 2.4.6. `POST /session` returns HTTP 405 and an empty body, then `SyntaxError: Unexpected end of JSON input`. The same test passes with `OPENCODE_BIN` pointed at OpenCode 1.19.5. No code change. The plan still targets 1.19.5.

`APP_EXE=none node test/app-omni-start.js` was skipped. `private/keys.json` is missing and `OPENCODE_BIN` was unset. It stays hidden (`ZDARMA_HIDDEN=1`). `node --check` is not enough for `src/main.js`.

## Not done

- Task 11. No packaged measurement. No scorecard change.
- README line 181 still says the Mac was never run and that file-swap update does not exist. Leave that until task 11 numbers make a line false. Line 95 already describes the zip swap and `look`.

## Next session

The 26 December implementation produced local arm64 DMG/ZIP artifacts, source startup measurements and update
replacement evidence. Use the newer plan and its evidence matrix for remaining manual or live-provider work.

Re-run `oc-system` only with OpenCode 1.19.5 if you need a green line. Run `app-omni-start` only when `private/keys.json` and `OPENCODE_BIN` exist. Then task 11: temp profile, one right-click Open, one Screen Recording prompt, then write numbers to `docs/SCORECARD.md`.
