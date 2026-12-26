---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-26 15:21
complexity: small
estimated_effort: "1"
---
# Clear baseline failures before publishing the mobile changes

## Goal
Oscar requested fixing existing test failures, then pushing only on green. All nine failing UI files and the same 80 named failures reproduced on facb111a52. Preserve behavior and coverage.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-26 15:21 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set complexity=small; estimated_effort=1; depends_on=[]; status=ready.

### 2026-12-26 15:21 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=in-progress.

### 2026-12-26 15:34 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Fixed native/React label parity and fixtures, Monozrakai Dark syntax background contrast (1.0945), browser mock locations, Enter-to-send harness and current privileged editing warning assertions. Focused 135 native, 63 composer, 25 other tests passed. Isolated runner uses clean HOME, offline dummy interface, room for 256-thread probe, local gh and verified Electron/Xvfb. Full check:changed passed. Publication requires a fresh green run.

### 2026-12-26 15:34 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=review.
