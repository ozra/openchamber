---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-12 22:43
complexity: large
estimated_effort: "3"
---
# Make the chat rail device-specific and add a compact mobile timeline

## Goal
Use a per-device rail choice. When Timeline is enabled on mobile, render thin spans for visualization and tap navigation without hover cards or text previews.

## Background
Both rail fields are currently profile preferences split by surface. The shared navigation hook hides both rails on mobile regardless of the choice.

## Requirements
- Persist rail enablement and kind on the individual device/browser. Preserve existing desktop choice on migration. Never propagate a later change to other devices.
- Reuse desktop span projection and navigation. Mobile Timeline shows thinner marks with a usable touch area, no previews, labels over chat, hover map or long-press popup. Support both tap to jump and continuous drag to scrub. Keep accessible labels and avoid taking over normal chat scrolling.
- Leave desktop interactions unchanged. Do not silently enable an unsupported mobile navigator mode.

## Acceptance criteria
- [ ] Two phones and a desktop can select different rail states and keep them after reload. Turning one off has no effect on the others.
- [ ] On a narrow viewport, tap a span to reach the intended row, including a folded instruction. Normal chat swipes and taps work. No preview appears on touch or long press.
- [ ] Dragging within the rail moves through the conversation continuously. Release or cancellation ends scrubbing; dragging outside the rail still scrolls normally.

## Out of scope

## Comments

### 2026-12-12 22:58 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-12 22:58 · oscar

Set status=in-progress.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Local rail settings, compact mobile spans and tap/drag navigation implemented. Integrated navigation passes with reconstruction row first. Pending physical-device acceptance.
