---
status: done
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
ended: 2026-12-26 17:56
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

### 2026-12-26 17:53 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Published private Android 2.10.2-orc2 (#5) after full suite and atomic fork push of 7927872644. Verified matching build 4 signer, package/version, archive integrity, mobile entrypoint, menu zoom correction and disabled bridge logging inside APK. Re-read latest-fork.json and APK SHA-256 ef4724c9518589615f1136b471c75e56b4f731995a4987cece13a7b697248b51. Legacy feed unchanged; no web swap. Await phone verification.

### 2026-12-26 17:56 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar indicated LGTM following the Android build 5 rollout.

### 2026-12-26 17:56 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=done; moved to done/.
