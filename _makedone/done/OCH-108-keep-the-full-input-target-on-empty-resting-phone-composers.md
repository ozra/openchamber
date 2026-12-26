---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-26 13:48
complexity: small
estimated_effort: "0.5"
ended: 2026-12-26 14:05
---
# Keep the full input target on empty resting phone composers

## Goal
Oscar wants an empty unfocused phone composer to look like the focused composer with keyboard closed, on Android and mobile web. Reuse shared open form and compact toolbar, with an inert-until-tapped prompt target, not editor focus or docking. Check tap expansion, unchanged nonempty previews, no keyboard on rest, compact controls and native/browser inset handling. Deliver via private APK, web deployment separately gated.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-26 13:48 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set complexity=small; estimated_effort=0.5; depends_on=[]; status=ready.

### 2026-12-26 13:48 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=in-progress.

### 2026-12-26 13:53 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Empty Android and mobile web resting composer uses the full surface, one-row controls and a 52px minimum prompt button. Keeps editor unmounted and undocked until tap. Five isolated ChatInput tests passed (both platforms, draft preview, IME send/queue), with unrelated Git mock warnings. Private APK 2.10.2-orc1-dev (#4) signed with matching certificate; package, archive, hash, and latest-fork.json verified; legacy feed unchanged. Await phone acceptance. Web bundle staged only; service untouched.

### 2026-12-26 13:53 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=review.

### 2026-12-26 13:58 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar on build #4 resting phone composer: “Looks perfect.” User acceptance recorded. No web swap or commit requested.

### 2026-12-26 14:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar accepted the empty composer on phone. Focused Android and browser checks passed. Web rollout remains a separate operational decision.

### 2026-12-26 14:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=done; moved to done/.
