---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-22 22:33
complexity: small
estimated_effort: "0.5"
ended: 2026-12-22 23:21
---
# Open mobile sessions on tap and show the grid on long press

## Goal
Tap a mobile session row to open it. Hold to show the floating grid. The center tile closes the menu without opening the session.

## Background
OCH-088 introduced a tap-first grid with Open in the middle. Oscar wants the same opening gesture as the linear menu.

## Requirements
Change the existing mobile row and grid directly. Reuse the linear long press and shared actions. Remove the repeat-tap shortcut. Keep edge positioning, explicit delete confirmation and outside dismissal.

## Acceptance criteria
- [ ] Tap opens the session. A hold opens the grid and release does not select anything.
- [ ] Center Close dismisses only. Scrolling and swiping do not open the menu.
- [ ] The center tile uses ordinary tile colors and shows only an X, even with labels on. Its accessible name is Close.

## Out of scope
Desktop and changes to the linear menu.

## Comments

### 2026-12-22 22:33 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set complexity=small; estimated_effort=0.5; status=ready.

### 2026-12-22 22:33 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-22 22:44 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.

### 2026-12-22 22:44 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Touch Chromium verified tap, hold, release over Delete, Close, outside dismissal, swipe, scrolling, RTL and linear mode. 16 row tests and 17 locale tests passed. Review noted the click test does not exercise hold and release. Verified those gestures in the browser harness. Awaiting phone acceptance.

### 2026-12-22 23:07 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-22 23:07 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Phone feedback: center Close is too prominent. Match normal tile colors, show only the X with no visible label, and retain the accessible name.

### 2026-12-22 23:12 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.

### 2026-12-22 23:12 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Deployed the neutral X-only center tile at 00:12:26 CET without restarting the server. Live mobile hash matches the staged build. Product tests skipped at Oscar’s request. Awaiting phone acceptance.

### 2026-12-22 23:18 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Oscar accepted the X-only menu and requested a local commit. The supervisor verified acceptance and canceled deferred rollback. Optional tests skipped as requested. The isolated precommit gate reported two inline comments and a runtime type check; resolve before committing.

### 2026-12-22 23:21 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Removed the two comments and made the grid renderer explicit without changing interaction. Isolated bun run check:changed passed for the menu alone, excluding concurrent work. The deployed menu was retained after operator acceptance.

### 2026-12-22 23:21 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=done; moved to done/.
