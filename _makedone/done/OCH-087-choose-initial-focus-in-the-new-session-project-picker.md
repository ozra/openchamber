---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-026]
complexity: small
estimated_effort: 0.5
created: 2026-12-19 10:18
ended: 2026-12-20 09:47
---
# Choose initial focus in the New session project picker

## Goal
Let people browse projects immediately on a phone without opening the keyboard, or start typing to search.

## Background
The dialog focuses its search input on open. The phone keyboard then covers projects that would otherwise be immediately tappable.

## Requirements
- Add Search / List next to the picker toggle in Sessions. Remember each surface separately. Proposed defaults: List on mobile, Search on desktop and web.
- Change initial focus in the shared picker directly. Reuse its project order, highlight, scroll and selection behavior.
- List focuses a non-editable list without requesting the soft keyboard. Search stays visible and tapping it starts text entry. Search mode focuses the field on open.

## Acceptance criteria
- [ ] On a phone, open twice in List mode. The last project is visible, the keyboard stays closed and one tap selects a project. Tap Search to filter.
- [ ] In Search mode, type immediately to filter. Both modes support arrows and Enter.
- [ ] Reload with opposite mobile and desktop choices and verify each is retained.

## Out of scope
- Changing other pickers, enabling the picker automatically or deploying this build.

## Comments

### 2026-12-19 10:24 · Assistant (GPT-6.3 Astra, ses_d745cb894ffeRLdOPp06tv7APB)

Set status=ready.

### 2026-12-19 10:24 · Assistant (GPT-6.3 Astra, ses_d745cb894ffeRLdOPp06tv7APB)

Set status=in-progress.

### 2026-12-19 12:21 · Assistant (GPT-6.3 Astra, ses_d71c6b3e2ffeQRQVvkTg32rqAu)

The swap wrapper exited 0. At the 12:21:18 UTC deadline, the supervisor kept the swap under operator acceptance and exited 0. No recovery was needed.

All recorded probes passed. At the deadline, local OpenChamber on :3096 returned HTTP 200 in 6 ms. Direct shared OpenCode passed in 84 ms. Public OpenChamber returned HTTP 200 in 111 ms, for reporting only.

The log does not confirm the served index SHA256 or picker defaults. Those need separate verification.

### 2026-12-20 09:47 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Oscar accepted all live changes and requested a local commit including tickets. Confirmed both picker setting keys in live SettingsView assets.

### 2026-12-20 09:47 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=done; moved to done/.
