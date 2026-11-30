# Test summary — czek-ai 0.15.46 (2026-11-30)

## What was reported (macOS)

`node test/all.js` on macOS (Node v26.13.1, `OPENCODE_BIN` unset → 35 `oc-*` tests skipped
by the runner) finished with **57 OK, 1 FAIL, 35 skipped**. The only failure:

```
omni-probe-slowpass.js — ENOTEMPTY: /var/folders/.../probe-slow-XXXX
```

The test removes its temporary OmniRoute `dataDir` in `finally`. That race is caused by
application code, not by the test.

## Root cause and source fix

`OmniRoute.stop()` called `killTree(p)` and returned immediately. `killTree()` on POSIX only
**sends** SIGTERM; OmniRoute's own shutdown (`server-ws.mjs`) waits for in-flight requests and
flushes its DB (up to `SHUTDOWN_TIMEOUT_MS`, default 30 s). It therefore kept writing into
`dataDir` after `stop()` returned and the caller deleted the directory → `ENOTEMPTY`.

Fixed in **`src/omniroute.js`**: after the SIGTERM, `stop()` now gives a short grace period
(300 ms) for the flush and then SIGKILLs the whole process group before it returns (Windows is
unaffected — `taskkill /T /F` is already synchronous). `stop()` now really means "no process
is still writing to `dataDir`".

Verified after the fix:

| Test | Result |
|---|---|
| `omni-probe-slowpass.js` × 3 | PASS × 3 |
| `omni-probe-pause.js` | PASS |
| `omni-probe-gate.js` | pass: true |
| `omni-pause-persist.js`, `omni-hang-memo.js`, `omni-cooldowns.js` | OK (persistence across restart intact) |
| `macos-platform.js` | OK |

No orphaned `omniroute serve` processes remain after these runs.

## Test edits — macOS support only

Per instruction, tests were touched only where they assumed Windows:

- `test/omni-restart.js` — uses the existing cross-platform `killTree()` from `src/platform.js`
  instead of calling `taskkill` directly (POSIX process group instead of `/T`).
- `test/oc-system.js` — expected prompt wording follows the current platform
  (`Git Bash` on Windows, `bash (…; macOS/Linux)` elsewhere, matching `systemContext()`).
- `test/oc-launch.js` — fake model waits before the copy steps so the "app still running"
  check does not race with the guard's shutdown on fast POSIX `cp`.

All three pass on Linux with a local OpenCode; no other test files were modified.

## Environment-only failures (not macOS, no test edits made)

The earlier Linux container run (no npm access for the DCP plugin, no Electron shared
libraries, no private teacher kit, stale skill count in that checkout) is a different
environment and is out of scope here. Those tests were left untouched as requested.

No key was committed; `grep -rE "(sk-or-v1-|nvapi-|gsk_|hf_|ghp_|github_pat_|AIza)[A-Za-z0-9_-]{16,}" src test docs share site` is empty.
