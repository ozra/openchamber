---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-04 08:44
complexity: small
estimated_effort: "0.25"
---
# Hide the three-dot menu button on session rows

## Goal
Hide the per-session three-dot trigger in the left session list. Keep the same actions available through right-click, touch long press and the keyboard context-menu shortcut. Check menu parity and focus restoration before hiding the button, and reclaim its reserved space without hiding other row actions or changing project and section menus. Keep this separate from the row density build in OCH-064.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-04 08:44 · OpenCode (GPT-6.2 Sol)

Oscar confirmed that the session title should use the width previously reserved for the three-dot trigger. Remove the empty slot and any padding or text mask held solely for that button. Compare the same long title at the same sidebar width with and without other visible actions or status marks; preserve space for those still-present controls.

### 2026-12-04 08:54 · OpenCode (GPT-6.2 Sol)

Set status=in-progress; depends_on=[]; complexity=small; estimated_effort=0.25.

### 2026-12-04 09:09 · OpenCode (GPT-6.2 Sol)

Tested together with OCH-067. In the same Chromium desktop fixture, the ellipsis is gone and the long title has 216 px instead of 188 px. Right-click and Shift+F10 opened the menu and Escape returned keyboard focus. Emulated phone long press opened the menu and the existing phone title width stayed unchanged. Header and other row controls remain available. 49 focused tests and scoped lint passed.

### 2026-12-04 09:09 · OpenCode (GPT-6.2 Sol)

Set status=review.
