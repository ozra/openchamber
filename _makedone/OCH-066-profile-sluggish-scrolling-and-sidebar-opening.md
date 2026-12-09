---
status: in-progress
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
complexity: small
estimated_effort: 0.5
created: 2026-12-01 12:45
---
# Profile sluggish scrolling and sidebar opening

## Goal
Oscar reports sluggish scrolling after the warm-switch deploy, with no established before/after difference; the pop-out menu was sluggish before too. The immediate test compares the existing look with an opaque, shadow-free variant on Firefox for Android. The wider investigation still separates transcript scrolling, sidebar scrolling, and opening the sidebar, and measures frame drops, long frames and click-to-visible time where possible.

## Background

## Requirements
- Oscar confirmed all reported tests were with the keyboard closed. Keep it closed for this comparison and use the same chat and sidebar state.
- The authorized diagnostic is a reversible, direct style override for Firefox Android's hosted mobile shell. Remove translucent glass and decorative shadows in the chat, composer and menus, including the top fade over chat text. Keep opaque theme fills, focus indicators, history depth, scroll anchors, and composer behavior.
- Change both effects together for this trial. The result cannot distinguish translucency and blur from shadows and fades.

## Acceptance criteria
- [ ] Focused checks confirm the intended style changes and browser scope. The prepared build is swapped only after separate authorization.
- [ ] Oscar checks the top edge of the transcript, transcript scrolling, sidebar opening and sidebar scrolling separately on his Android phone with the keyboard closed.

## Out of scope
- A permanent styling decision, keyboard changes, or a claim that either effect is the cause without separate evidence.

## Comments

### 2026-12-01 12:49 · oscar

Oscar clarified that his acceptance tests are on Firefox for Android, where the slowdown matters. Desktop feels sluggish but acceptable; use desktop only as a comparison. Prioritize Firefox on a physical Android phone, with the current and previous builds compared without swapping production. Do not treat Chromium with an Android user agent as proof of Firefox performance. Still to confirm: whether the worst scrolling is in the chat transcript, the session list, or both. Measure sidebar open separately.

### 2026-12-01 12:54 · oscar

Same-phone comparison from Oscar: Chrome Android feels much snappier than Firefox Android. Firefox is his daily browser, so using both has a RAM trade-off. This points to a browser-dependent cost but is not attribution. Candidate A/B on physical Firefox: baseline versus temporarily opaque/no backdrop blur, then isolate sidebar transition from list mounting and compare transcript scroll with keyboard closed/open; viewport compensation kicks in on Firefox setups that shrink only the visual viewport. Keep tests temporary and compare against Chrome with same chat/state.

### 2026-12-01 13:12 · oscar

Set status=ready.

### 2026-12-01 13:12 · oscar

Set status=in-progress.

### 2026-12-01 13:18 · OpenCode (GPT-6.2 Sol)

Implemented the authorized Firefox Android hosted-mobile paint trial. Both hosted web entry paths reach the mobile renderer; native Capacitor is excluded. It removes the chat top fade, the translucent portion of the bottom fade, the sidebar list fade, and the composer and popup soft shadows. The mobile header, chat code actions, and popups use opaque theme fills. The bottom cover behind live-tail controls, surface edges, and focus styling stay in place. The sidebar drawer itself already has an opaque background. The drawer transition, scroll handling, and keyboard code are unchanged.

Focused Oxlint and Firefox 142 Gecko computed-style checks passed. The fixture used the shipped baseline CSS, then the trial override, and was rerun with reverse stylesheet order. It checked the marker for Android Firefox and its exclusions, computed fills and shadows, the live-tail cover, focus, and restoration when the marker is removed. An independent one-shot review led to an explicit top-fade selector and edge outlines. The paint trial is not a physical-device performance measurement. The combined comparison cannot distinguish blur and translucency from shadows and fades. Oscar reported that the keyboard was closed throughout his tests; repeat the same chat and sidebar interactions with it closed.

### 2026-12-01 13:33 · oscar

Physical Firefox Android acceptance: Oscar reports much faster transcript scrolling, sidebar opening, and session switching, plus a crisper appearance. This is a strong subjective result for the combined trial; no individual effect was isolated. Oscar wants the same look on desktop, with timeline textboxes kept legible. Track desktop rollout separately.
