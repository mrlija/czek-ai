# macOS parity upgrade for czek-ai 0.15.141

26 December 2026 · Apple Silicon · Implementation checklist

A student should be able to install czek-ai, start a first chat while OmniRoute finishes installing, use the agent safely and update the app on a Mac. Keep the shared Electron, OpenCode 1.19.5 and OmniRoute architecture. Work in small, independently reviewable changes. Leave the packaged-app proof from task 11 until the source build passes.

[Design](../specs/2026-12-06-macos-parity-design.md) · [Original tasks](2026-12-06-macos-parity.md) · [Checkpoint](2026-12-06-macos-parity-checkpoint.md) · [Project rules](../../../AGENTS.md) · [Scorecard](../../SCORECARD.md)

## 0. Establish the baseline

The local merge at `c7fe13e` includes upstream through `3cf30b6`. Use `23e2f1d` as a reference for the earlier Mac branches. The working tree already contains changes beyond the merge. This table records static inspection, with runtime results still pending.

| Area | Present in the working tree | Remaining work |
| --- | --- | --- |
| Finder and shell | [Platform helpers](../../../src/platform.js), PATH prefix at startup, Darwin shell fallback in [OpenCode server](../../../src/opencodeServer.js) | Check Finder launch and child environment |
| Git | Real Git detection, tool filtering and translated splash error | [Startup](../../../src/main.js) awaits the tools but ignores a false Git result |
| Screenshots | Guard registration, race callback, `CZEK_LOOK_URL` and [Mac capture](../../../src/look-darwin.js) | Exercise the full path and permission denial |
| POSIX launches | [Launch guard](../../../src/guard/launch.mjs) recognizes paths and app bundles | First process with a matching name can belong to another user task |
| Updates | Mac release kind, ZIP selection, digest checks and bundle helper exist | Download readiness and both install actions still assume Windows setup |
| Packaging | [Build config](../../../package.json) lists DMG and ZIP, ad-hoc identity | CLI explicitly requests DMG only |
| Test inventory | [Registry](../../../tools/funkce/seznam.mjs) already includes the four Mac tests | Verify generated [feature list](../../FUNKCE.md) and fix stale test assumptions |
| Packaged application | Previous measurements cover individual components | Obtain arm64 evidence for the entire student flow |

- [ ] Record the commit, dirty paths, OS, architecture, Node, Electron, OpenCode and OmniRoute versions. Compare the merge and local edits separately. Preserve local changes and port individual missing branches only.
- [ ] Run the Phase 3 baseline suite before changing behavior. Save command, exit status, duration and first failure per test outside the repository. Repeat under the same conditions after each affected change.

```sh
git status --short --branch
git diff 23e2f1d c7fe13e -- src/main.js src/opencodeServer.js src/guard/launch.mjs
git diff HEAD -- src/main.js src/opencodeServer.js src/guard/launch.mjs tools/funkce/seznam.mjs docs/FUNKCE.md
sw_vers
uname -m
node --version
npm ls electron --depth=0
```

**Isolation for every phase.** Run each test in a fresh temporary home with separate `ZDARMA_USER_DATA`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME` and `XDG_CACHE_HOME`. Set `ZDARMA_HIDDEN=1`. Allocate unused OpenCode, bridge, replica and debugging ports per run. Check overrides inside each harness. Point `OPENCODE_BIN` at the pinned Darwin binary and `ZDARMA_OMNIROUTE_ROOT` at an isolated installation where required. Use synthetic projects, settings, credentials and local services by default. Keep browser launches and permission prompts out of automation. Stop owned processes before removing test data.

[Replica tests](../../../test/app-replica.js) can read the home directory independently of the app profile. Seed their inputs under the temporary home, clear inherited APPDATA and check that all reads and writes stay isolated. Never link to or copy a personal profile. Mark a test blocked if it cannot run safely until its harness is adapted.

**Exit condition** — The initial results distinguish reproducible failures, unavailable dependencies and skipped platform branches. No existing edit has been discarded.

## 1. Complete startup and process handling

- [ ] In [main](../../../src/main.js) and [OpenCode server](../../../src/opencodeServer.js), verify that a sparse Finder PATH gains existing Homebrew and Cargo directories once, preserves existing entries and finds portable Node when needed. Test missing directories, empty SHELL falling back to /bin/bash, an explicitly set shell and the system prompt. Keep Git out of the tools list when only the Apple stub exists.
- [ ] Add a missing-Git regression to [splash](../../../test/app-splash.js) and [early start](../../../test/app-early-start.js) using a simulated lookup. Cover Homebrew Git, CLT Git and the stub without CLT. Do not invoke the installer stub or modify system Git.
- [ ] Make successful tool readiness a prerequisite for both calls to `offerEarly()` and the normal `openMain()` path on macOS. A false Git result must keep the translated error visible, suppress “Začít hned” and prevent OpenCode from serving. Exercise missing, slow and ready OmniRoute. Keep parallel installation and the early handoff when Git is available.
- [ ] Check that early and normal starts both expose `POST /czek/look` through [race](../../../src/race.js) and [guard](../../../src/guard/look.mjs). With a mocked capture, assert a PNG on success and a clear permission error on denial. Keep screenshots separate from browser input.
- [ ] Extend [POSIX launch tests](../../../test/guard-launch-posix.mjs) for relative binaries, quoted paths, `open -a`, delayed launches, failed launches, Cargo and ordinary commands. Track a newly launched instance by its executable and process identity. Never adopt the first name match. On ambiguous ownership or timeout, report the outcome and leave unrelated instances alone. Test with two same-name processes and a stale PID file.
- [ ] Verify lock release before rebuild and cleanup of owned descendants, including [autocheck](../../../src/guard/autocheck.mjs) timeouts. Preserve Windows executable handling and one-shot Cargo behavior.

After **every** change to main, run a hidden app start in the isolated environment and inspect the startup log. A syntax check alone cannot establish that the main process started.

```sh
APP_EXE=none node test/app-splash.js
node test/oc-system.js
node test/oc-poison.js
node test/oc-restart-port.js
node test/oc-fetch-hold.js
```

**Exit condition** — Startup handles both Git outcomes, early chat still works, 499 recovery retains the port and process tests leave the unrelated instance running.

## 2. Build both artifacts and complete the update flow

- [ ] Set `dist:mac` to `electron-builder --mac dmg zip --arm64`. Keep the existing artifact naming, ad-hoc signing and portable dependencies. Verify both files belong to this build.
- [ ] Extend [release selection tests](../../../test/release-update.js) and [release selection](../../../src/releaseUpdate.js) for mixed platforms and architectures, reversed asset order, unrelated ZIPs and DMG-only releases. Prefer the matching Mac ZIP. Open the release page for a matching DMG alone. Skip releases without a compatible artifact.
- [ ] In main, distinguish a downloadable packaged Mac ZIP from Windows setup and manual downloads. Keep source checks manual. Carry the selected kind, file, version, size and digest through pending state. Clear stale readiness on removal or failed verification. Keep the renderer's existing available, ready and manual states.
- [ ] Route both the update card and Settings through the same install decision. For Mac, verify the downloaded file again, resolve the running bundle with `macBundleFromExec` and hand it to [spawnMacAppUpdate](../../../src/devUpdate.js). Quit only after successful helper launch. Keep Windows setup, portable, Linux and development updates on their current paths.
- [ ] Extend [bundle replacement tests](../../../test/upgrade.js) and [notification tests](../../../test/app-update-notify.js) using a local fake release service, a disposable bundle and a simulated relaunch. Cover missing or incorrect SHA-256, truncated and changed files, zero or multiple bundles, unwritable destinations and failed replacement. Preserve the old app on failure. Confirm a valid ZIP replaces exactly the test bundle and requests one relaunch. Exercise both UI entry points.

```sh
node test/release-update.js
node test/dev-update.js
node test/upgrade.js
APP_EXE=none node test/app-update-notify.js
npm run dist:mac
```

**Exit condition** — Both arm64 artifacts exist. The local update matrix passes without contacting production releases or replacing an installed application. Packaged behavior remains to be measured in Phase 5.

## 3. Align the test suite with the current product

- [ ] Reconcile [macos-platform](../../../test/macos-platform.js) with the pinned OpenCode version. The test imports five helpers absent from the current server exports (`isOpencodePage`, `redactOpencodeLog`, `opencodeBasicHeader`, `opencodeConnectUrl` and `parseSessionCookie`). Trace the original assertions to the version they cover. Test the active server behavior directly and separate any later-version expectations. Preserve coverage of log masking. Do not introduce unused production APIs to satisfy a stale test.
- [ ] In [oc-vision](../../../test/oc-vision.js), expect `look` on Darwin and Windows and verify absence on Linux. Replace the PowerShell-only image generator in [app-vision](../../../test/app-vision.js) with a portable PNG fixture preserving its text and color assertions. Retain model readiness waits.
- [ ] In [app-wizard](../../../test/app-wizard.js), check the fake value is absent from persisted plaintext when encryption is available. Record unavailable secure storage as blocked for Keychain proof. Keep interactive permission requests in Phase 5.
- [ ] Extend [class-cache](../../../test/class-cache.js) with a synthetic cache beside a test bundle, a missing manifest and a corrupt artifact. Preserve Windows PortableGit coverage. Use system Git on Mac.
- [ ] Validate the existing entries for `macos-platform`, `look-darwin`, `ripgrep-darwin` and `guard-launch-posix`. Register new tests in the same inventory and review generated changes separately from the baseline edits.

Run the following checks individually so an early failure does not hide later results. Use the same list for Phase 0 and the final regression run.

```sh
node test/macos-platform.js
node test/look-darwin.js
node test/guard-look.mjs
node test/guard-launch-posix.mjs
node test/guard-launch.mjs
node test/guard-autocheck.mjs
node test/ripgrep-darwin.js
node test/upgrade.js
node test/dev-update.js
node test/release-update.js
node test/guard.mjs
node test/folder-trust.js
node test/i18n.js
node test/billing.js
node test/monitor.js
node test/race.js
node test/class-cache.js
node test/oc-vision.js
```

**Exit condition** — All applicable checks pass on Darwin. Repeat affected launch, startup, vision and release tests on Windows and Linux. Record native results separately from simulated platform checks. A successful process exit with a skip message counts as SKIP.

## 4. Exercise the complete source application

- [ ] Run the rows below serially with `APP_EXE=none`, the Phase 0 environment and fresh fixtures. Use `ZDARMA_DOCS` for a temporary Documents root. Check that the selected project is isolated before sending a prompt. For tests using a replica, configure `REPLICA_OC_PORT` explicitly.
- [ ] Separate local tests from downloads and live model calls. Use a preinstalled OmniRoute for restart scenarios. For a clean installation, unset the binary and installation overrides that would skip the download. Never put provider credentials in commands, reports or artifacts.

| Scenario | Command inside the isolated environment | Required observation |
| --- | --- | --- |
| Cold start | `PLUG=1 node test/app-splash.js` | Node, OpenCode and OmniRoute install under test data. Record time to readiness |
| First chat | `node test/app-first-chat.js` | Files land under `Documents/czek-ai` in the fixture |
| Early chat | `node test/app-early-start.js`, then repeat with `INSTALL=1` | Chat opens during installation. A queued message proceeds once and tiers become available |
| Wizard | `ZDARMA_SKIP_NET=1 node test/app-wizard.js` | Fake input, validation, completion and persistence work within the supported offline cases |
| Project safety | `node test/app-folder-trust.js` | Untrusted plugins, MCP and programs do not start before consent |
| Catalog | `node test/app-models.js`, then repeat with `INDUCE=startup` | The model picker recovers after temporary unavailability |
| Restart | `node test/app-models-restart.js` | The cached catalog remains usable while OmniRoute restarts |
| UI | `node test/app-ui.js`, `node test/app-klik.js` and `node test/app-okna.js` | Layout and controls work in Czech and English without external windows |
| Update | `node test/app-update-notify.js` | The in-app card and Settings agree on ready and manual updates |

- [ ] Run live checks only with dedicated test credentials and available quota. For `node test/app-omni-start.js` use `CZEK_TEST_KEYS` pointing to an isolated file. Require a nonempty healthy catalog, a wizard probe response and zero main-process errors. For `node test/app-monitor.js` and `node test/app-vision.js` seed only synthetic replica data with test providers. Verify a recorded call, model routing and a correct image answer. Keep any run requiring a personal profile blocked until the harness accepts an isolated fixture.
- [ ] Record one row per run with commit, platform, test, mode, elapsed time, expected and observed behavior, status and sanitized evidence. Use PASS for observed success, FAIL for a mismatch, SKIP for an inapplicable branch and BLOCKED for a missing prerequisite. Include the reason for every non-pass.

**Exit condition** — Required source workflows have passed before packaged validation. Report blocked live checks separately. Keep corresponding parity claims open until evidence exists.

## 5. Prove the packaged arm64 app (original task 11)

Rebuild from the exact revision tested in Phase 4. Use a disposable Mac account or VM for Finder and OS permission checks. Keep automated Electron runs hidden. A human performs the interactive checks separately and records only sanitized outcomes.

```sh
set -eu
npm run dist:mac
version=$(node -p "require('./package.json').version")
base="dist/czek-ai-${version}-mac-arm64"
test -s "$base.dmg"
test -s "$base.zip"
hdiutil verify "$base.dmg"
unzip -t "$base.zip"
shasum -a 256 "$base.dmg" "$base.zip"
```

- [ ] **Artifact validation.** Inspect the DMG and ZIP independently. Verify a single expected bundle, version, arm64 executable and ad-hoc signature. Set `BUNDLE` to each extracted copy and record `file "$BUNDLE/Contents/MacOS/czek-ai"`, `codesign --verify --deep --strict --verbose=2 "$BUNDLE"` and `spctl --assess --type execute --verbose=4 "$BUNDLE"`. Record Gatekeeper policy separately from signature validity.
- [ ] **Manual first launch.** Record the macOS version, distribution method, quarantine state, actual Gatekeeper result and any user action the OS requires. Do not promise that a specific Finder gesture works. If launch is blocked, document the blocker before claiming install support.
- [ ] **Startup measurements.** Time launch to splash, early chat availability, agent readiness and first usable response. Record one clean install and three warm starts, with individual timings and warm median. Verify system Git presence and the missing-Git splash on separate fixtures. Confirm the default project directory and portable tools.
- [ ] **Manual permission checks.** Use a fake value for an Electron safeStorage round trip. Restart the same build and repeat after an ad-hoc rebuild. Record whether Keychain access persists, prompts again or fails. With a synthetic window, check Screen Recording denial and authorized capture through `/czek/look` before and after the rebuild. Never include a real desktop screenshot in evidence.
- [ ] **Packaged update.** Serve a local fake release with a matching ZIP and digest. Upgrade a disposable writable copy, verify the new version, a single relaunch and preservation of test settings. Repeat with a damaged archive and confirm the old bundle remains usable. Check DMG-only manual behavior without opening a browser in automation.

**Exit condition** — A result exists for every row, with measured timings and separately identified OS restrictions. A blocked launch, missing required flow or untested update keeps packaged parity open.

## 6. Measure, document and prepare the release

- [ ] Inspect the [benchmark](../../research/2026-11-22-claude-e2e/bench-czek.js) for Linux defaults and its local key-file dependency. Use explicit Darwin binary paths, isolated data and dedicated test credentials in the ignored local file only. If prerequisites are absent, record BLOCKED. Run matched revisions back to back with the same fixture, tier, model availability and settings. Report hidden tests passed, duration, failures and quota effects. Compare to Windows only where the workload and configuration match.

```sh
set -eu
test -x "$OPENCODE_BIN"
test -d "$ZDARMA_OMNIROUTE_ROOT"
OUT=$(mktemp -d "${TMPDIR:-/tmp}/czek-mac-bench.XXXXXXXX")
printf '%s\n' "$OUT"
node docs/research/2026-11-22-claude-e2e/bench-czek.js "$OUT/feature" zdarma-max feature
node docs/research/2026-11-22-claude-e2e/bench-czek.js "$OUT/bugfix" zdarma-max bugfix
```

- [ ] Use a distinct temporary `OUT` per revision. Record the 15-test feature and 8-test bugfix results separately. Do not attribute a network or provider difference to the platform.
- [ ] Update the [checkpoint](2026-12-06-macos-parity-checkpoint.md) with the tested revision, results and unresolved items. Add the repeatable Mac test commands to [CLAUDE.md](../../../CLAUDE.md), which AGENTS.md links to. After code changes run `node tools/agent-doc.mjs --oprav`, correct stale descriptions and run `node tools/funkce.mjs`. Inspect generated diffs and run `git diff --check` plus the repository's pre-commit key checks.
- [ ] Add measurements to the [scorecard](../../SCORECARD.md) only with evidence. Update [README](../../../README.md) with verified arm64 installation steps, Git requirements, observed permission behavior and remaining limitations. Keep untested combinations explicit.
- [ ] Prepare an arm64 DMG and ZIP from the same revision. Verify release metadata includes the SHA-256 digest for the ZIP. For the release-notes fallback use a 64-digit hexadecimal digest followed by whitespace and the exact filename. Check the local release fixture against the final filenames. Publication is a separate action.

**Exit condition** — Every claimed capability links to a passing run or measured manual outcome. The release checklist lists outstanding blockers, artifact names, checksums and the tested revision. No personal data, credentials or unreviewed logs enter the repository.

## Deferred work

## Implementation record

Implemented and verified on Apple Silicon source runs. Platform helpers, Git gating, pinned OpenCode discovery,
POSIX process ownership, macOS screenshots, arm64 DMG/ZIP packaging, release selection, safe bundle replacement,
update notification paths and portable test fixtures are in the working tree. The applicable source and mock suites
pass, including `app-early-start.js` with an isolated install fixture. The remaining items are explicitly blocked or
manual. They include notarized distribution, Gatekeeper and Finder interaction, Keychain and Screen Recording prompts,
and a live provider with a vision-capable model. Windows and Linux native reruns were not repeated in this pass.

Keep these as separate proposals if classroom needs change. Intel artifacts require an Intel test machine. Bundled Git requires a size, license and cache review. A teacher distribution pack requires its own installation test. Developer ID signing and notarization require an Apple distribution decision. Tauri input automation requires a Mac-specific implementation beyond screenshots. VS Code panel parity requires testing [extension discovery](../../../vscode/czek-ai/extension.js) with the packaged app.
