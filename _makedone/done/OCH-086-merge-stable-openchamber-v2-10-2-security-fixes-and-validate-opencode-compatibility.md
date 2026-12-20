---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-17 22:10
complexity: large
estimated_effort: "3"
ended: 2026-12-18 23:31
---
# Merge stable OpenChamber v2.10.2 security fixes and validate OpenCode compatibility

## Goal
Preserve fork behavior, verify security fixes and matching runtime pins, build without restart. Separate approval required for swap.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-17 22:10 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

Set complexity=large; estimated_effort=3; depends_on=[]; status=ready.

### 2026-12-17 22:10 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

Set status=in-progress.

### 2026-12-17 22:25 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

Authorized stable v2.10.2 (b9024742d5243a3a9b1229c0fe90b6f94b0511d8) merge from 8834d28661 in isolated security/och-086. All 96 conflicts resolved. User requested latest stable OpenCode; updated coordinated workspace pins to 2.6.3, PTY to 0.6.1 and ported bundled rewind handling; CLI integrity verified and standalone empty 2.4.2 → 2.6.3 DB startup tested, not a live-data rehearsal. Clean frozen dependency install with lifecycle scripts disabled; SDK/account builds, generated registries, server and UI source type checks, trust/workflow/fs tests passed; pack test passed after adapter fix. Fork instruction viewer reconstruction remains gated to 2.4.2. Timeline regression investigation still open. Root disk critically low. No live upgrade, restart or publication. Preserve concurrent primary checkout edits. Require disk headroom, final integration tests, DB recovery plan, UI build and separate approval for detached deployment.

### 2026-12-18 23:17 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

User approved deployment. Merge e1aa9428dc fast-forwarded, source runtime loads and isolated 74 MiB build verified byte-identical in dist.new. Timeline fixes passed 21 tests. Unrelated local timeline edits preserved outside build. Predeploy DB backup ~/.local/state/och086-predeploy.Ssk2P6/opencode.db integrity, FK and counts clean. Rehearsed 2.6.3 on private copy: parent session readable, 879 sessions, quick_check ok. UI rollback alone does not revert runtime or database.

### 2026-12-18 23:19 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d748d6b17ffeP3ByjC0Wa81RRU)

Detached unit och-deploy-OCH-086-20261219-001750-c7d2c3c30456d9fe (target e1aa9428dc): observations.log at 23:19:16 UTC records swap wrapper exit 2, startup failure or refusal, supervisor exit 2. No acceptance window, deadline decision or supervisor follow-up mutation. No recovery result recorded; active build unknown. Local OpenChamber :3096 — no result. Direct OpenCode :4096 — no result. Public URL — no result. OpenChamber 2.10.2, OpenCode 2.6.3, session list, chat, mobile and timeline remain unverified. Follow-up: inspect the unit journal for the wrapper cause and confirm active versions and service health before considering a retry.

### 2026-12-18 23:31 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

The first startup timed out before the HTTP listener responded; the wrapper restored the previous UI. The detached retry of the identical e1aa9428dc bundle succeeded. Verified the deployed UI checksum and healthy local server, authenticated OpenCode and public HTTP checks. Oscar reloaded and explicitly accepted; supervisor recorded and verified acceptance. The independent timeline edits were excluded from that build.

### 2026-12-18 23:31 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

Set status=done; moved to done/.

### 2026-12-18 23:33 · oscar

Frontend-only retry e1aa9428dc (och-deploy-OCH-086-20261219-002602-057ac58f8615dc6a): swap wrapper exit 0. At 2026-12-18 23:33:10 UTC the supervisor kept the swap by operator acceptance; both local deadline checks passed. Local OpenChamber :3096 HTTP 200 (4 ms); direct OpenCode :4096 HTTP 200 (1 ms); public OpenChamber HTTP 200 (79 ms, report only). Supervisor exit 0. No recovery needed. Live packages/web/dist/index.html SHA-256 matches expected e5ac96b4a234ecd0faf54f9e4b98f7ec815f6521fedd8d6780092ac734b269f1. No deployment follow-up indicated.
