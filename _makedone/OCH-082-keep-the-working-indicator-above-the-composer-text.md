---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-13 10:20
complexity: large
estimated_effort: "3"
---
# Keep the working indicator above the composer text

## Goal
Move the live working status to the top edge of the composer, outside the editable area, so it never covers the draft or caret.

## Background
While the model is working, its status overlaps the user's draft. The exact wording was paraphrased; identify the live status surface rather than matching a literal string.

## Requirements
- Reserve space immediately above the composer's top border for active status. Do not cover text, caret, selection, controls or the last chat row. Keep the existing status behavior and remove unused space when idle.
- Follow the top edge as the composer grows, scrolls or resizes. Keep long model names and status text within the viewport.

## Acceptance criteria
- [ ] Type while generation runs on desktop and a narrow phone with keyboard open. Verify single-line and multiline drafts, long status text, expanded input, and transitions to idle. Status never overlaps the editable area or intercepts input.

## Out of scope

## Comments

### 2026-12-13 19:49 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-13 19:49 · oscar

Set status=in-progress.

### 2026-12-14 11:57 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-14 11:57 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Moved working status out of the editable text area. Chromium layout checks passed including multiline, narrow and RTL. Prepared production build, pending swap and user acceptance on physical phone.
