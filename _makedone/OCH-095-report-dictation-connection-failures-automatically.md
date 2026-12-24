---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-22 09:16
complexity: medium
estimated_effort: "1"
---
# Report dictation connection failures automatically

## Goal
Use shared dictation transport. Send only bounded dial timings, failure and numeric close metadata via authenticated runtime HTTP with bounded transient retry. Join by random dial ID to server upgrade arrival, rejection and ready. Keep only the last three attempts including failures, no per-attempt journal. Accept when a stalled socket reports without console work, success makes no failure POST and private fields cannot enter logs. No timeout or speech routing changes. No open questions.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-22 09:16 · OpenCode (GPT-6.3 Astra, ses_d62fad9ccffegkeV6h9qtSe7md)

Set depends_on=[]; complexity=medium; estimated_effort=1; status=ready.

### 2026-12-22 09:16 · OpenCode (GPT-6.3 Astra, ses_d62fad9ccffegkeV6h9qtSe7md)

Set status=in-progress.

### 2026-12-22 09:24 · OpenCode (GPT-6.3 Astra, ses_d62fad9ccffegkeV6h9qtSe7md)

Web: authenticated HTTP on failed dial; web and hosted mobile retain shared URL auth. Electron: same runtime transport. Capacitor: same through direct or relay. VS Code: no new dictation capability. No new read endpoint. Private connections.json replaces per-attempt journal output and retains at most three attempts independently of audio. No change to worker retention or speech routing. Read-only review identified pre-auth eviction, delayed cross-tab retry and unbounded shutdown. Fixed by staging unverified upgrades in bounded memory until authorized or joined by an authenticated report, ordering failures by elapsed age and freezing writes on shutdown with a one-second drain deadline. Regression tests passed with rejected upgrades, a stale report, a hung writer and a real socket that missed ready. User testing after standard restart: reload, try dictation, report any timeout without opening developer tools; confirm correlated dial metadata in private snapshot.

### 2026-12-22 09:27 · OpenCode (GPT-6.3 Astra, ses_d62fad9ccffegkeV6h9qtSe7md)

Final production build staged; workspace type-check, server types, Electron checks and workspace lint passed. 157 client/transport tests passed with Bun isolation (two runtime auth assertions failed when unrelated suites shared a global, all passed individually and isolated). Server dictation, real upgrade and HTTP, rotation on reused socket, server routes, shutdown and relay tests passed. Standard supervisor dry run passed. No live swap yet. Awaiting restart approval and user test.

### 2026-12-22 09:27 · OpenCode (GPT-6.3 Astra, ses_d62fad9ccffegkeV6h9qtSe7md)

Set status=review.

### 2026-12-22 12:17 · OpenCode (GPT-6.3 Astra, ses_d62fad9ccffegkeV6h9qtSe7md)

Oscar approved standard restart. Detached deployment och-deploy-OCH-095-20261222-131715-174f2809b087b223 child ses_d6250c487ffejp7U9ieS6FAX10. Live PID changed, local and public health HTTP 200, shared daemon port verified, both served the staged asset with connection-failure and age_ms. Window opened 13:17:24 CET. Await user dictation and explicit acceptance.

### 2026-12-22 12:25 · OpenCode (GPT-6.3 Astra, ses_d6250c487ffejp7U9ieS6FAX10)

Detached deploy och-deploy-OCH-095-20261222-131715-174f2809b087b223: swap wrapper exit 0. All checks passed throughout seven minutes. At 2026-12-22 12:24:24 UTC the supervisor kept the swap and exited 0. Local OpenChamber :3096 HTTP 200 (3 ms); direct shared OpenCode passed (89 ms); public OpenChamber HTTP 200 (118 ms, report only). No rollback or recovery needed. Read-only follow-up: /health ok (shared-service); served main-BZzIJjzX.js references penDragRelay-DnF6KjtS.js, which serves the dictation/connection-failure marker. No live dictation or audio inspection. User testing and explicit acceptance pending; no deploy intervention needed.
