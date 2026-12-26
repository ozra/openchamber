---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-01 15:05
complexity: medium
estimated_effort: "1"
---
# Expose text size controls in the installed mobile web app

## Goal
Make the existing interface and chat font size controls easy to find from Settings in the installed mobile web app, where browser zoom is unavailable. Reuse per-surface settings if they already apply; first verify whether the controls are absent, hard to find, or ineffective in Android Firefox standalone mode. Check live preview, reset, persistence after relaunch, and no desktop preference changes. Keep this separate from the current density build.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-26 10:04 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar approved 2026-12-26: supersede font-only proposal with one master mobile zoom, 75–175% by 5, live and resettable to 100. Shared Appearance control and mobile root styling, not a forked view: reuse shared settings layout, keep value device-local. Acceptance: mobile browser and Android APK scale whole UI including composer and icons with reflow, independent existing spacing/line density still works, persists across launch without changing desktop. Build private in-place APK update; no live deployment.

### 2026-12-26 10:04 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set complexity=medium; estimated_effort=1; status=ready.

### 2026-12-26 10:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=in-progress.

### 2026-12-26 10:14 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Implemented Settings → Appearance → Mobile zoom with device-local persistence, 75–175% in 5-point steps, reset and keyboard/viewport compensation. Agent reports 103 focused tests passed plus Chromium at zoom bounds. Awaiting on-device acceptance. No web deployment.

### 2026-12-26 10:17 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Private Android 1.0.1-oscar (code 2) released via authenticated file route. Same signer as code 1 verified; package, APK integrity, mobile entrypoint, zoom, installer code and release digest verified. No web swap. Awaiting phone review.

### 2026-12-26 10:17 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=review.

### 2026-12-26 14:08 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Review corrected overflow for zoomed line-capped editors by measuring in layout pixels. Extracted the appearance hook, device controls and search entries; focused appearance checks passed. No APK rebuild or web rollout in this commit batch.
