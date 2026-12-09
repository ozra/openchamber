---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-01 21:31
complexity: trivial
estimated_effort: "0.25"
---
# Remove the floating jump-to-bottom button on phones

## Goal
Remove the floating jump-to-bottom arrow above the phone chat composer. The docked composer leaves the end reachable by manual scrolling.

## Background

## Requirements

- Remove the jump button on phones without adding a replacement.
- Keep manual scrolling, live-follow and older reading position behavior, composer docking and focus, and the separate background-work action.

## Acceptance criteria
- [ ] In phone chat, scroll back and then manually reach the last message above the dock. The jump button never appears or takes focus.
- [ ] Focusing the composer still docks the editor. The existing background-work action stays available when it applies.
- [ ] The jump button still works in desktop chat.

## Out of scope

Tablet and desktop layout, and the sidebar download action.
## Comments

### 2026-12-01 21:33 · oscar

Oscar confirms manual scrolling is enough for now. Remove only the floating jump-to-bottom arrow in phone chat; do not add a replacement jump control. Preserve the docked composer, manual reachability of the last message and reading-position behavior. Desktop is unchanged. No implementation authorized by this clarification.

### 2026-12-01 21:36 · general (GPT-6.2 Sol)

Set complexity=trivial; estimated_effort=0.25; depends_on=[]; status=ready.

### 2026-12-01 21:36 · general (GPT-6.2 Sol)

Oscar approved implementation and wants to test this with the phone session-row change. The phone chat has no replacement jump button. The last message must remain reachable by manual scroll, older reading position and composer focus must stay intact, and the desktop arrow must keep working. The sidebar download action is outside scope.

### 2026-12-01 21:36 · general (GPT-6.2 Sol)

Set status=in-progress.

### 2026-12-01 21:53 · general (GPT-6.2 Sol)

The phone shell hides the jump button and retains the separate background-work action when available. The Chromium phone app kept the arrow hidden at the end and while reading older messages. A touch swipe reached the last message above the composer again, and tapping the prompt focused the editor in its transcript dock. In the desktop app, the arrow appeared while reading and returned the transcript to the end. The sidebar download action uses its existing path. Focused lint and 165 tests passed. Independent review found no remaining code defects. Physical phone acceptance remained open.

### 2026-12-01 21:53 · general (GPT-6.2 Sol)

Set status=review.

### 2026-12-01 22:16 · oscar

Oscar expands scope: remove the floating transcript jump-to-bottom button on desktop too, with manual scrolling and no replacement. Preserve bottom reachability, saved reading positions, keyboard navigation and composer behavior. The verified stage still removes it only on phones; rebuild only after approval of the expanded scope.
