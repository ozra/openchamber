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
# Anchor the phone session menu correctly under mobile zoom

## Goal
Oscar reports APK 3x3 menu opens down-right with increasing offset further down the list. Verify scaled phone menu positions and web parity.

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

Removed duplicate body zoom from the viewport positioner, restored it on the popup and constrained tile width. Touch Chromium: 75/100/115/150/175%, three heights, edges, RTL and safe areas. At 115% y drift reduced from 91 to 0.1 px. 17 row tests and full commit gate passed. Device acceptance and APK rollout pending.

### 2026-12-26 15:34 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=review.
