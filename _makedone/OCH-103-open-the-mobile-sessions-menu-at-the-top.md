---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-24 17:21
complexity: small
estimated_effort: 0.25 dev-days
---
# Open the mobile sessions menu at the top

## Goal
Opening the phone drawer currently centers the selected session or project. Start at the top each time so In work is visible in Oscar’s layout. Keep the current row highlighted, respect section ordering and allow scrolling until the drawer is closed. Leave desktop unchanged.

## Background
The mobile drawer and tablet sidebar share a list. A request on each open centers the current row, often deep in Projects.

## Requirements
Target the first row once per drawer opening using the existing virtualizer. Keep the tablet sidebar's current-row behavior, selection and live scroll anchors.

## Acceptance criteria
- [ ] Open from a project below the fold and see the first section.
- [ ] Scroll down, close, reopen and see the top again. Manual scrolling while open still works.

## Out of scope
Changing section order, desktop or tablet sidebar behavior, and server changes.

## Comments

### 2026-12-24 17:46 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Set status=ready; complexity=small; estimated_effort=0.25 dev-days.

### 2026-12-24 17:46 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Set status=in-progress.

### 2026-12-24 17:52 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Mobile drawer now requests the first row once per open. Tablet retains selection lookup. Reproduced at 792 px down in a 26-project phone fixture, verified reopening at 0 after scrolling to 560 and 790 px. All 17 focused tests pass including the new drawer vs tablet case. Review found no issues. Approx. 20 lines added including 10 test and 1 guard. Staged for UI-only swap.

### 2026-12-24 17:52 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Set status=review.

### 2026-12-24 19:40 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Oscar confirmed LGTM on the deployed phone drawer. Supervisor verified acceptance and cancelled deferred rollback. Optional checks offered.
