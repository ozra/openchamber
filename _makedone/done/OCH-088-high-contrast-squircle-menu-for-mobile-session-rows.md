---
status: done
complexity: medium
estimated_effort: "3"
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-19 19:03
ended: 2026-12-20 09:45
---
# High-contrast squircle menu for mobile session rows

## Goal
Make session actions easy to see and tap on a phone.

## Background
The mobile session row menu can offer more than 8 actions because lead destinations and extension actions vary by session.

## Requirements
Default to the floating grid with labels on. In grid mode, one tap on a mobile session row opens a 3×3 grid of high-contrast squircles. Center Open session on the tap point so a second tap opens that session. Shift the grid only enough to clear screen edges and safe areas. Outside taps dismiss without reaching the background. Keep scrolling, swiping, expansion and badge taps independent.

Offer two persistent mobile settings: session menu style (floating grid or regular linear list) and grid labels (on or off). Preserve the label preference when switching styles. Keep accessible names in both modes. Keep the original linear menu available and share action handlers and eligibility checks. Desktop stays unchanged.

Float the 9 tiles directly over the session list with no shared backing frame or backdrop blur. Use 12px gaps and pull each corner inward by 6px on both axes. Use an open envelope for Mark read and a closed envelope for Mark unread.

Use the existing project picker and session tree move rules. Copy session ID copies the identifier alone. Keep unavailable actions in place.

## Fixed placement
| Start | Center | End |
|---|---|---|
| Delete | Archive | Rename |
| Mark read/unread | Open session | Mark done/Track |
| Copy session ID | Move to another project | More |

More lists Pin/unpin, Copy session link, Lead/Take over, lead appearance, handoff destinations and extension actions as applicable.

When the grid shifts, a quick repeat tap at the original point opens the session even if another tile is now there. This takes precedence over tile and dismissal handling. Otherwise the visible targets apply. The first deliberate Delete tap arms the tile and turns it red without closing the menu. Only a second tap on the armed tile confirms deletion, as in swipe. Clear the armed state on dismissal, another action or a change of target session.

## Acceptance criteria
- [ ] A fresh mobile profile opens the floating grid with labels. Switching styles and reloading preserves both preferences. In regular list mode a tap opens the session and a long press opens the labeled list.
- [ ] The floating grid has no common panel. Labels fit without overlapping other tiles. The four corners sit closer to the center than on a square grid.
- [ ] Enabled icons stand out against their tiles in light and dark themes. Each icon has an accessible name.
- [ ] One tap opens only the menu. A second tap on Open session opens the original row's session, even if the list has reordered.
- [ ] Tapping B outside A's menu closes the menu only. A subsequent tap on B opens B's menu.
- [ ] All tiles stay visible near each edge. A rapid repeat tap at the original point cannot accidentally archive or modify a session.
- [ ] Verify all 9 fixed positions, ID clipboard content, project selection and the labeled More list.
- [ ] A quick edge double tap never arms Delete. One deliberate tap on Delete leaves the session intact. Only tapping the red tile again deletes it. Reopening always starts unarmed.

## Out of scope
Desktop, other row types and swipe actions.

## Comments

### 2026-12-19 19:06 · oscar

Set status=ready.

### 2026-12-19 19:06 · oscar

Set status=in-progress.

### 2026-12-19 19:18 · oscar

Set status=review.

### 2026-12-19 19:18 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Implemented the mobile grid. Verified Cancel, Rename, More, Back, lead handoff listing and dismissal in a 390px touch browser, including light, dark and RTL layouts. Reproduced a quick dismissal leaving Archive under the next tap. The attached outside-tap.mjs failed before the fix and passed afterward. All 16 session row tests passed. Awaiting phone acceptance.

### 2026-12-19 20:32 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=ready; complexity=medium; estimated_effort=2.

### 2026-12-19 21:20 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=ready; estimated_effort=3.

### 2026-12-19 21:26 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=in-progress.

### 2026-12-19 22:08 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=review.

### 2026-12-19 22:08 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Built mobile assets. Verified touch placement, outside dismissal, quick edge double tap, Copy ID, Delete arming and confirmation, key repeat protection, grid labels and linear mode on the production mobile page in Chromium. Verified the project picker on the dev page. UI type-check reports 2 errors in the unrelated timeline rail test at line 148. Awaiting phone acceptance. No deployment.

### 2026-12-20 09:45 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Oscar accepted the live work and requested a local commit including tickets. The mobile grid is served by the live mobile bundle. The build changes run during staging and need no service restart.

### 2026-12-20 09:45 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=done; moved to done/.
