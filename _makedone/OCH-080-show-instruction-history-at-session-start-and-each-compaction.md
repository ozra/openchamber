---
status: review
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
