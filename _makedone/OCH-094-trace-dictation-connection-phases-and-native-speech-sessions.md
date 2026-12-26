---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-22 08:55
complexity: medium
estimated_effort: "1"
---
# Trace dictation connection phases and native speech sessions

## Goal
Diagnose intermittent Firefox connection timeouts. Record bounded browser phase timings and numeric close codes, correlate server start, correction and final or failure with native STT via a fresh 32-hex trace per dictation. Accept when stalled and successful attempts can be distinguished without recording content, credentials, URLs or raw errors. Preserve timeout, retry and retention behavior. Shared transport change for all existing dictation clients. No open questions.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-22 08:55 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Set depends_on=[]; complexity=medium; estimated_effort=1; status=ready.

### 2026-12-22 08:55 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Set status=in-progress.

### 2026-12-22 08:57 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Oscar approved scope change: server generates trace_id and reports it to the browser. Add installation opt-in only via OCH_DICTATION_REPLAY_DIR for the last three native recordings with audio, including interrupted sessions. Private mono 16 kHz PCM16 replay files, atomic replacement across restarts, bounded memory, serial writes, no symlink following or public route. No expiry. Tests use isolated directories. Operator owns storage provisioning and activation.

### 2026-12-22 09:03 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Server generates a 32-character lowercase hex trace per stream and sends it to the browser and native STT. Browser: console.table(window.openChamberDictationDiagnostics()) for 200 local events. [Dictation] server lines carry connection, trace, phases and whether correction changed text. Linux opt-in OCH_DICTATION_REPLAY_DIR must point to a dedicated pre-existing 0700 directory. Private 0600 WAV slots, trace at byte 44, first sample at 92. Includes disconnect/cancel with PCM. No expiration, no client retention change, no route. Review raised concurrent writer and interrupted temporary file risks: added directory flock and startup cleanup with overlap and restart tests. Disabling storage leaves existing files for operator cleanup.

### 2026-12-22 09:04 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Headless Firefox 142 with ready withheld timed out at 10,001 ms before and after the change. The new ring distinguished socket_open then connect_timeout. Successful isolated Firefox → actual Node dictation runtime/service → mock native WebSocket returned the same trace in browser, STT start and WAV and exact synthetic PCM. 30 browser transport/sender tests passed. Approved wrapper built the 74 MB staged UI; verified diagnostic accessor in the bundle. Deployment and acceptance pending. No changes to running services. Independent review used the available general agent, which reports the same model; different-model review remains outstanding.

### 2026-12-22 09:04 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Set status=review.

### 2026-12-22 09:05 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Final focused tests: 92 server and 30 client tests passed, including rotation after module reload, separate writer queues, interrupted temp cleanup, symlink rejection, correction change and close codes. Server type checking, Electron syntax checks and workspace lint passed. 518 lines added: 321 production including 30 guard/branch lines, 159 tests, 38 documentation. Acceptance: after approved standard swap and refresh, check successful dictation trace from browser to journal to WAV, then interrupt a nonempty native capture and confirm rotation.

### 2026-12-22 09:05 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Root type check passed: 6,970 files across eight projects. All automated checks run for this change passed.

### 2026-12-22 09:07 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Set status=in-progress.

### 2026-12-22 09:09 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Independent GPT-6.2 Sol review: reproduced missing WAV immediately after awaiting runtime stop (ENOENT). Dictation stop now awaits the shared replay writer after interrupting active sessions, even if worker shutdown throws. The existing graceful shutdown loop awaits stop before exit. A 5 s cap logs replay_shutdown_timeout on slow storage. Replay filesystem tests run only on Linux. New integration tests check immediate interrupted PCM and trace availability at stop resolution and the deadline with fake timers. Passed all 106 tests in the dictation and graceful shutdown suites, server type check and server lint. Server and test edits only; verified staged UI still contains the diagnostics accessor and no UI source changes since staging. CLI source loader reads server TS on standard restart. No deployment or restart.

### 2026-12-22 09:09 · OpenCode (GPT-6.3 Astra, ses_d630ad30dffe0yNmuqUiLJ3RUb)

Set status=review.

### 2026-12-25 08:03 · technical agent (GPT-6.3 Astra, ses_d6d25d1c7ffeFG1sFZRIkNTocU)

Delayed deployment record from detached supervisor och-deploy-OCH-094-20261222-100919-b831ef51d4e6121e: deployment retained at 2026-12-22 09:16:28 UTC after seven-minute window. Wrapper and supervisor exit 0, local HTTP 200 (8 ms), direct shared OpenCode passed (124 ms), public HTTP 200 (109 ms). Browser diagnostic accessor verified locally and publicly; replay directory configured 0700, no replay_unavailable reported. No rollback or audio access. Deployment verification only, not user acceptance.
