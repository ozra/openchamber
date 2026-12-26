---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-094, OCH-095]
created: 2026-12-25 11:21
complexity: small
estimated_effort: "0.25"
---
# Retain ten private dictation replays and diagnostics

## Goal
Extend WAV slots and private diagnostic rows from three to ten. Verify oldest eviction, restart, failed dials and privacy without raising active capture memory limits.

Follow-up: temporarily raise both windows to 50 for English/Swedish detection evaluation. Revisit the ten-run baseline once the issue is resolved, including explicit handling of recordings that would fall outside rotation.

## Background

## Requirements
Use the existing private store. Preserve independent rotation and current restart semantics.

## Acceptance criteria
- [x] The eleventh audio capture replaces the oldest of ten private slots.
- [x] Ten attempts remain after eleven streams or dials; late events do not restore an evicted row.
- [x] During benchmarking the 51st capture evicts the oldest WAV and diagnostic attempts rotate at 50.
- [ ] Deploy the temporary cap and confirm with Oscar.
- [ ] Revisit retention after the investigation.

## Out of scope

## Comments

### 2026-12-25 11:21 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Set depends_on=[]; complexity=small; estimated_effort=0.25; status=ready.

### 2026-12-25 11:21 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Set status=in-progress.

### 2026-12-25 11:24 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Extended WAV slots and attempt rows via one history limit, leaving live PCM and pre-auth limits alone. Three targeted tests failed before and all 150 dictation tests passed after. Independent review found no issues. No UI source changes; previously wrapper-built OCH-104 staged frontend validated with dry run (1411 files). Standard detached restart approval pending; UI-only cannot activate server edits.

### 2026-12-25 11:24 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Set status=review.

### 2026-12-25 18:32 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Oscar approved standard deployment. Previous UI deployment completed; rebuilt from current sources with wrapper, standard dry run passed. No dedicated OpenChamber availability check on skyfall/frontier; systemd summary not eligible for suppression, left fully monitored. No host downtime or Checkmk flags. Standard supervisor to verify service health and rollback.

### 2026-12-25 18:37 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Follow-up approved: temporarily retain latest 50 recordings and diagnostic attempts for bilingual investigation. Check slot 49, 51st eviction and two-digit trace handling. Return to ten after resolution; do not silently delete extra slots. Separate restart approval required.

### 2026-12-25 18:37 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Set status=in-progress.

### 2026-12-25 18:38 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Temporary 50-run change: three extended tests failed on the ten-run limit, 150/150 dictation tests passed at 50. Independent review found no issues. Maximum retained WAVs 288,004,600 bytes excluding transient writes and separate benchmark copies. No change to recognition or concurrency. Standard deploy pending.

### 2026-12-25 18:38 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Set status=review.

### 2026-12-25 18:39 · OpenCode (GPT-6.3 Astra, ses_d51869575ffeI10gAuAS2Y1kY4)

och-deploy-OCH-106-20261225-193201-4969699de50b0dc6 (ten-slot build): swap wrapper exited 0 at 18:32:07 UTC. All grace checks passed. At 18:39:07 UTC local OpenChamber :3096 returned HTTP 200 (2 ms); direct shared OpenCode passed (57 ms); public OpenChamber returned HTTP 200 (44 ms, report only). Supervisor kept the swap on local checks and exited 0. No recovery needed. No replay_unavailable entry in observations.log; health checks do not verify replay behavior. This result does not cover the later 50-run change.

### 2026-12-25 18:41 · OpenCode (GPT-6.3 Astra, ses_d53277256ffennlOPUk4NMBifU)

Oscar explicitly approved the 50-session standard deployment when ready. Previous ten-run supervisor retained the swap. New wrapper build passed 19:41 CET. Verified limit 50 and healthy hosts, still no dedicated availability check to silence. No monitoring suppressed.

### 2026-12-25 18:49 · OpenCode (GPT-6.3 Astra, ses_d517d9e36ffeG4ztP4fwQgY4xZ)

Temporary 50-session deployment och-deploy-OCH-106-20261225-194148-973e1740f73b688a superseded the ten-run build. Swap wrapper exited 0 at 18:41:55 UTC. All grace checks passed. Deadline 18:48:55 UTC: local OpenChamber :3096 HTTP 200 (3 ms); direct shared OpenCode passed (56 ms); public OpenChamber HTTP 200 (45 ms, report only). Supervisor kept the swap on local checks and exited 0. No recovery needed. No replay_unavailable in the OpenChamber service journal from launch through deadline. No live dictations or private audio accessed; functional retention and replay remain unverified.
