---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-11-30 21:29
complexity: small
estimated_effort: "0.5"
ended: 2026-12-04 08:27
---
# Tighten phone composer controls and add reasoning and agent pickers

## Goal
On phones, bring the attach, permission and goal buttons closer while preserving usable tap targets. Give model, reasoning level and agent more room on the same row. Follow-up to OCH-062.

## Background

## Requirements
- Open direct reasoning and agent pickers from the composer buttons on every shared composer layout. Show the current choice and let users select any available option in one step.
- Apply spacing changes only to the phone toolbar. Keep the existing model picker, selection ownership, keyboard shortcuts, keyboard-flush layout, single scroll and dictation behavior.
- Modify the shared components directly. The picker behavior applies to every composer, and existing menus, sheets and selection handlers already own the options and writes.

## Acceptance criteria
- [x] Check the open composer at narrow phone widths, including with a keyboard-sized viewport, and verify that the three action targets remain usable.
- [x] Check direct selection, the current-choice marks and dismissal on the phone pill, open phone composer, fullscreen and wider layouts.
- [x] Verify keyboard navigation and retained draft text and caret; get a second review before staging the build.
- [ ] Accept the composer changes on the phone after an approved swap.

## Out of scope
- Changing cycle shortcuts or the model picker's interactions.
- Swapping the live build without a separate go.

## Comments

### 2026-11-30 21:34 · OpenCode (GPT-6.2 Sol)

Set status=ready.

### 2026-11-30 21:34 · OpenCode (GPT-6.2 Sol)

Oscar approved implementation and clarified that direct picker behavior applies in all composer contexts. The spacing change remains phone-only.

### 2026-11-30 21:34 · OpenCode (GPT-6.2 Sol)

Set status=in-progress.

### 2026-12-01 07:25 · OpenCode (GPT-6.2 Sol)

Reproduced short-tap cycling in the isolated mobile web app. With the change, Chromium touch tests confirmed direct effort and agent selection on the 320 px open composer and the 390 px pill, and on the 360 px fullscreen composer. At 320 px the three action targets remained 36 × 36 px, the glyph centers moved from 36 px to 33 px apart, and removing 4 px of padding on each side gave the picker group 8 more px. Both sheets fit above a simulated 460 px keyboard edge. Fullscreen selection returned focus to the same caret; fixture dictation inserted text at the caret and kept its actions above the keyboard edge. The independent GPT-6.1 Sol review ran in a verified child session using the repository review instructions after direct launch of the named agent failed. Its one finding was that mobile BTW could still edit or exit the side draft while a sheet was open. The patch releases the editor while opening the inline picker and consumes Escape in the top sheet. The focused UI type-check, lint and 84 tests passed; the browser follow-up for BTW and wider layouts is still running.

### 2026-12-01 07:34 · OpenCode (GPT-6.2 Sol)

Browser follow-up confirmed direct selection and current-choice marks on 1280 px desktop and 820 px tablet layouts, including Arrow keys and Ctrl+N/P. The 390 px dark RTL toolbar mirrored its three 36 px targets, and the picker showed its selected agent. The mobile BTW review scenario now passed with mouse and hardware-key emulation: the sheet took focus, typing did not edit the draft, Escape closed only the sheet, and selecting a different agent left the side draft active. The 320 px editor and 360 px fullscreen checks also passed after the focus fix.

### 2026-12-01 07:37 · OpenCode (GPT-6.2 Sol)

The 390 px new-session draft also passed: both selections applied and were marked on reopen, the sheets fit above the simulated keyboard, and focus returned to the same caret with the draft text intact. Physical phone and native shell acceptance remained open.

### 2026-12-01 07:43 · OpenCode (GPT-6.2 Sol)

Set status=review.

### 2026-12-01 08:33 · oscar

Oscar reports that the mobile UI is now really good and specifically likes the new input box. Preserve the composer layout in the next density pass. This is positive device feedback, not an explicit check of each picker or a request to close the ticket.

### 2026-12-04 08:27 · OpenCode (GPT-6.2 Sol)

Set status=done; moved to done/.
