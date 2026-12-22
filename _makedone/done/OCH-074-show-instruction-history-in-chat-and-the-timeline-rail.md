---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-12 10:37
complexity: large
estimated_effort: "5"
ended: 2026-12-22 09:21
---
# Show instruction history in chat and the timeline rail

## Goal
Inspect instructions in the order OpenCode applied them, with a filename when available, expandable text, and approximate token counts.

## Background
OpenCode v2.4.2 records startup instructions as a baseline for model requests. The initial instruction event has no text, and OpenChamber skips textless instruction events. Later updates with text can become system records; the notice filter currently hides routine instruction changes and nested `AGENTS.md` loads. The rail derives spans from the rendered chat rows.

Prefer the local OpenCode database, read-only, for the initial baseline. Supplement with durable server records wherever that improves coverage. No dependency on live capture. Show the current epoch baseline, which can differ from session startup after compaction. Keep transcript updates and nested loads on the existing session API.

## Component strategy
Keep SQLite, schema checks, source decoding and rendering in an isolated optional server module. The extension SDK supports services and panels but has no native transcript row contribution. Prefer a small shared integration for a typed row provider, with fork-owned presentation and navigation using the existing list/rail. No change to model requests. No raw database access from clients. Bind access to the authorized local session and instance; exclude protected content, logs, shares and exports.

## Requirements
- The same session on the same server must show the same instruction records, source labels, text, ordering and token estimates on desktop and mobile for the same session state. Opening a session after the fact must work without any client having been connected during the run.
- Derive the view from durable server-side sources on cold load and reconnect. No UI hook, browser storage, per-device capture or memory-only server cache may be required. Live events may refresh the view but cannot be its only source. Keep row expansion and scrolling local to each viewer.
- Require a baseline manifest for the first release. Show the active epoch baseline in verified render order, before the first prompt for uncompacted sessions. Label compaction and unknown order honestly. Later changes stay at recorded positions; identify diffs as diffs.
- Validate the supported schema and source encodings before interpreting values. Distinguish unsupported schema, unavailable database, absent baseline and partial data. No writes, migrations, speculative fallback or chat startup dependency. Keep the normal chat, rail and subsequent records usable on any failure.
- Render collapsed rows with a source label, a filename or path when file-backed and known, and an approximate token count for each available text. Expanding a row reveals the full available instruction text; identify counts as estimates, not provider usage.
- Give each displayed instruction, including each startup instruction, its own collapsed row and clickable system span. Use the existing chat row and rail layout pipeline.
- Distinguish recorded instruction text from an explicitly labeled link to the current file. Show metadata-only entries for protected text without leaking it; do not infer missing sources, text, counts, or ordering.

## Decisions
- Opt-in, off by default. Display only verifiable supported formats; indicate unavailable agent/provider text and order explicitly. No speculative prompt reconstruction.

## Acceptance criteria
- [ ] Run a session with no viewer open, including a nested file load and an instruction update. Open it independently on desktop and mobile, hard-reload both, and reconnect after a missed update. With the same permissions and session state, verify matching records, ordering, text and counts without sending another prompt. Repeat after clearing transient server caches.
- [ ] Baseline rows precede the first prompt for uncompacted sessions with supported data. Discoveries and reloads appear in order without duplicate rows when live events are joined to history.
- [ ] Fixtures cover changed tables/columns, unknown encoding, corrupt or missing blobs, locked or absent DB and missing session state. Failures never block chat, invent empty success, or trigger schema changes; show one quiet availability notice and keep verified rows.
- [ ] Clicking a system span navigates to its row. Expanding an available row shows its text and source; computed token estimates describe only the text they count.
- [ ] Protected text and unavailable historical snapshots do not appear in chat, the rail or exports. Old sessions do not pass present-day file contents off as historical snapshots.

## Out of scope
- A raw inference request dump, provider-side hidden instructions, and exact billed token attribution.
- The standalone horizontal timeline panel.

## Comments

### 2026-12-12 11:27 · oscar

Set complexity=large; estimated_effort=5.

### 2026-12-12 11:27 · oscar

Set status=ready.

### 2026-12-12 11:27 · oscar

Set status=in-progress.

### 2026-12-12 11:39 · oscar

Set status=review.

### 2026-12-12 11:39 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Implemented opt-in profile preference under Chat → Messages → Activity. The authenticated server reads only local managed baseline records and checks schema and hashes. Recorded file loads, skill messages and later changes use the existing transcript. No capture hook, model request change or new snapshot store. The separately generated system prompt is excluded. Read-only smoke test of this session returned six ordered sources. Focused runs: 55 chat/rail tests and 18 route/reader tests passed, including disabled mode, settings write race, navigation, plain text, authorization and degraded storage. Pending: deployed desktop/mobile comparison, cold reload, reconnect and explicit acceptance.

### 2026-12-12 15:51 · OpenCode (GPT-6.3 Astra, ses_d95134b1cffeurK2BuqNhubKQ9)

och-deploy-OCH-074-20261212-164346-99f8cd03aa7bb6b4: swap wrapper exit 0. Supervisor kept the swap at 15:50:53 UTC on 2026-12-12 because both local checks passed; supervisor exit 0. No recovery or rollback needed.

Deadline: local OpenChamber :3096 HTTP 200 (8 ms); direct OpenCode :4096 HTTP 200 (1 ms); public OpenChamber HTTP 200 (81 ms, report only). During grace, local and public OpenChamber both timed out at 15:48:56, 15:49:26 and 15:50:41 UTC. Direct OpenCode had no authenticated listener on the first probe but returned 200 from 15:44:08 onward, including during all three timeouts.

Follow-up: investigate intermittent web timeouts. Health probes did not verify Settings → Chat → Messages → Activity → Show instruction history, expandable baseline/update rows, estimated token counts, desktop timeline navigation or mobile reload consistency. UI review remains pending.

### 2026-12-20 00:28 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Approved refinement: classify completed AGENTS.md reads as directory instructions in the existing display projection, retaining tool output and distinguishing session reads from startup and automatic loads. Ordinary documentation reads stay tools. No model or storage changes.

### 2026-12-20 00:30 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Implemented session read notices alongside the original calls. Automatic nested loads use Instructions added. Checked 47 focused tests plus a rendered MessageList fixture with mobile rail navigation and recorded output. Review caught a namespaced read variant, now covered. About 50 lines added across source, docs and tests, 27 test lines and 3 guards. Pending user acceptance.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar accepted the work and requested closure of all remaining tickets in the batch.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
