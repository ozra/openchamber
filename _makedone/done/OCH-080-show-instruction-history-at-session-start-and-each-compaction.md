---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-13 10:18
complexity: large
estimated_effort: "3"
ended: 2026-12-22 09:21
---
# Show instruction history at session start and each compaction

## Goal
Render compact, readable instruction blocks at their actual boundaries. Distinguish recorded snapshots from incomplete evidence and current reconstruction. Preserve future snapshots without misrepresenting historical data.

## Background
The managed database contains one instruction_state per session. In the example chat the completed compaction is sequence 1914, the retained baseline starts at 1915 and event is empty. The UI currently moves that baseline to the first loaded row when no boundary is loaded.

## Requirements
- Show the estimated total token count in each block header, visible when collapsed. Sum the displayed instruction estimates once per source, excluding labels, explanatory notes and duplicate wrappers. Indicate partial totals when sources are unavailable or protected; do not report an unknown count as zero. Keep a current reconstructed prompt estimate distinct from historical totals.
- Anchor initial and subsequent blocks by actual session start and completed compaction, including paged history. Never repeat the latest baseline in older slots. Clearly label missing or partial records and keep recorded changes at their real positions.
- Investigate durable sources for older snapshots. If unavailable, propose opt-in, server-side retention with protection, deletion and restart behavior before adding storage. No dependency on an open client. Keep current model reconstruction separate from historical evidence.
- Match expanded text to compact tool output typography on mobile and desktop. Preserve wrapping, copying, file actions, token counts and individual rail navigation.

## Acceptance criteria
- [ ] Initial and post-compaction blocks each have their own total. Expanding or collapsing rows leaves it unchanged; unavailable sources mark the estimate partial.
- [ ] Test zero, one and several compactions, unloaded boundaries, missing history and reload on a second device. No duplicate or misattributed blocks.

## Out of scope

## Comments

### 2026-12-13 19:49 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-13 19:49 · oscar

Set status=in-progress.

### 2026-12-14 11:57 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-14 11:57 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Implemented verified boundary placement, unknown snapshot markers, token totals (current reconstruction separate), compact typography and navigation. Live DB check: six sources, ~6128 tokens at the last compaction. Server and UI tests cover stale and unverified data and paging. No new storage: propose separate opt-in retention of verified snapshots at session and compaction boundaries in protected server storage, tied to session deletion and purge on disable. Needs approval before adding storage.

### 2026-12-14 13:04 · OpenCode (GPT-6.3 Astra, ses_d8b5f6d58ffeaUJpri8uJHS46d)

och-deploy-OCH-080-20261214-135648-f5cb32bf0ced6323: swap wrapper exit 0. At 2026-12-14 13:03:55 UTC the supervisor kept the swap by operator acceptance; both local deadline checks passed. Supervisor exit 0; no recovery or rollback needed. Local OpenChamber :3096 returned HTTP 200 (4 ms); direct OpenCode :4096 HTTP 200 (1 ms); public OpenChamber HTTP 200 (118 ms, report only). Direct OpenCode initially had no authenticated listener but passed from 12:57:12 UTC onward. Local and public OpenChamber timed out once at 12:57:28, then passed from 12:57:40 onward. No operational follow-up indicated. Visual UI review remains separate from health checks.

### 2026-12-20 13:29 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Set status=in-progress.

### 2026-12-20 13:30 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar revised the total: include the current reconstruction once, before all sources, as a static control-plane header. Separate viewer metadata from prompt text in both existing renderers. Keep boundary placement and the shared projection.

### 2026-12-20 13:39 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Static total above the reconstructed prompt includes it once. Partial and unavailable cases stay explicit. Removed inline excerpts and moved paths and notes out of the copyable body. Both focused test files passed (13 tests), review clean. Reproduced in isolated Chromium and checked native rows, expanded content, narrow RTL and missing data. 102 added lines including 26 test lines and no new defensive guards. Not deployed. Awaiting user validation.

### 2026-12-20 13:39 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Set status=review.

### 2026-12-20 15:39 · OpenCode (GPT-6.3 Astra, ses_d6beb454bffePGU6rPFNCln5xv)

The UI-only swap wrapper exited 0. At the 15:39:02 UTC deadline on Dec 20, the supervisor kept the swap and exited 0. PID 385675 was unchanged and served hashes matched all 10 paths. Local OpenChamber :3096 returned HTTP 200 in 7 ms. The direct shared OpenCode check passed in 81 ms. Public OpenChamber returned HTTP 200 in 110 ms, report only. All grace checks passed. No recovery was needed. Oscar will refresh Jeeves and check that the combined token estimate appears above the reconstructed prompt and copied text excludes notes and paths.

### 2026-12-20 15:49 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar accepted the deployed viewer refinement after the supervisor had already retained the swap. The separate Jeeves editing problem remains open under OCH-091.

### 2026-12-20 16:17 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Replaced a test-only matcher unsupported by the workspace type declaration with an exact partial-total label check. All 10 focused tests and UI type-check pass.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar accepted the work and requested closure of all remaining tickets in the batch.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
