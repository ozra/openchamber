---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-16 15:42
complexity: medium
estimated_effort: "1"
---
# Align the timeline viewport frame with visible chat content

## Goal
The frame excludes the visible reply even after scrolling to the end and back. Clicking its span lands on the correct text while the frame still covers earlier spans.

## Background
On the work installation, a reply starts near the top of chat. Its hover preview identifies a span well below the frame. Only after scrolling into the comparison table does the frame reach that span.

The rail estimates each span's offset within a row by weight. Compare those offsets with rendered message positions and the click target before choosing a fix. Use synthetic content for reproduction.

## Requirements
Correct the existing rail's frame mapping. Preserve navigation and hover identity. Check both viewport edges against rendered content.

## Acceptance criteria
- [ ] With several tool calls followed by a long table reply, the frame includes the reply span near its upper edge when the reply starts near the top of chat.
- [ ] Clicking the span and scrolling to the end and back both maintain alignment after layout settles.
- [ ] Verify frame coverage against visible content while scrolling through the table and into the next message. Add regression coverage.

## Out of scope
Changing span styling or navigation behavior.

## Comments

### 2026-12-16 19:34 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Set complexity=medium; estimated_effort=1; status=ready.

### 2026-12-16 19:34 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Set status=in-progress.

### 2026-12-16 19:35 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Direct correction in the existing fork rail. Use the committed render rows from MessageList for geometry and keep projection, navigation and scroll scheduling shared. No new settings or list subscriptions. Work stays linear in rows and spans at layout refresh, with two binary searches per scroll frame.

### 2026-12-16 19:42 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Reproduced with the actual TimelineRail and buildTimelineRows in an isolated Chromium fixture using a measured synthetic transcript, 28 tool calls and a 96-row table. After clicking the reply in grouped mode the old frame started at 24.53 px and the reply at 517.70 px. The corrected frame starts at 517.71 px. All six grouped, expanded and folded LTR/RTL runs passed click, hover, scroll-back and table boundary checks. The list handle and jump callback were simulated. Reviewed and covered live groups, text slices and mixed tool/text rows. 52 rail tests, focused lint and UI type-check passed. Awaiting user acceptance on the work session.

### 2026-12-16 19:42 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Set status=review.

### 2026-12-16 20:05 · OpenCode (GPT-6.3 Astra, ses_d7f90d002ffevKnkaCrGyJW78q)

The swap wrapper exited 0. At 20:05:27 UTC on 2026-12-16, the supervisor kept the Timeline viewport frame fix and exited 0. No rollback or recovery ran.

- Local OpenChamber `:3096` timed out once during startup and returned HTTP 200 in 4 ms at the deadline.
- Direct OpenCode `:4096` initially had no authenticated listener. Every subsequent check passed, including HTTP 200 in 1 ms at the deadline.
- Public OpenChamber timed out 3 times during the grace period. All checks from 20:00:13 UTC passed, including HTTP 200 in 82 ms at the deadline. Public checks were report-only.

Oscar still needs to verify the frame alignment in the UI.
