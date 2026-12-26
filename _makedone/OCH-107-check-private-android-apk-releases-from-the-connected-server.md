---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-26 10:05
complexity: medium
estimated_effort: "1"
---
# Check private Android APK releases from the connected server

## Goal
Reuse the Android update toast, About action and existing authenticated runtime; compare installed Android versionCode against a private, explicitly published latest manifest. No service changes, public hosting, silent install or arbitrary remote download URL. Check on launch, foreground with throttling, and by hand. Verify same signer and a higher code for this in-place update. Separate from server updates.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-26 10:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Scope: Android fork release builds identified by native version suffix. Feed via existing authenticated raw file transport, not a new exposed service. Tests: compare current/older/newer, reject malformed metadata, check packaged identity, verify release file and metadata. No automatic publishing on build. Use existing toast/About to avoid a second poller.

### 2026-12-26 10:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set depends_on=[]; complexity=medium; estimated_effort=1; status=ready.

### 2026-12-26 10:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=in-progress.

### 2026-12-26 10:12 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar chose in-app install like Huset. Retrieve via app login only on tap, stream into private cache, validate SHA-256, package, signer and newer code before Android installer. Android controls install permission/confirmation. No automatic installation.

### 2026-12-26 10:14 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Implemented direct logged-in Android check and native installer. Private channel only for -oscar APKs. Tested higher/equal/older code, malformed feed, authenticated request and no token in download URL (3 tests, 16 assertions), focused lint clean, Java compiled. No new public service or port. In-app end-to-end installation requires a later published APK and device testing.

### 2026-12-26 10:17 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Private Android 1.0.1-oscar (code 2) released via authenticated file route. Same signer as code 1 verified; package, APK integrity, mobile entrypoint, zoom, installer code and release digest verified. No web swap. Awaiting phone review.

### 2026-12-26 10:17 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=review.

### 2026-12-26 11:39 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Version alignment during 1.0.2-oscar release: installed build 2 requires X.Y.Z-oscar at both manifest and native APK verification. Keep latest.json as bridge to code 3; code 3+ reads latest-fork.json permitting BASE-orcN and BASE-orcN-dev labels, with monotonic versionCode independent of publication count. Do not assign new orc numbers on APK builds.

### 2026-12-26 11:39 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=in-progress.

### 2026-12-26 11:46 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Published 1.0.2-oscar (#3), same signer verified, matching SHA-256 cc3348ca1a9c6fd38343bea69732cd850f639a01138985f86b768ca051758b2e on both private manifests. Leave latest.json at bridge 3; future releases replace latest-fork.json using publication labels. Three release tests passed, APK entrypoint and manifest paths inspected. Unauthorized fetch rejected. Await real phone update from code 2.

### 2026-12-26 11:46 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=review.

### 2026-12-26 13:45 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar is adopting the packaged Android app as his daily driver after testing build 3. Treat the APK as his primary phone surface for future mobile changes; keep browser parity. Positive feedback, installation route not explicitly confirmed.

### 2026-12-26 14:08 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Pre-commit review: Capacitor debug bridge can log installer arguments including authorization. Disabled Android bridge logging. Verified Capacitor CLI loads loggingBehavior=none. Extracted About controls. Build 4 remains unchanged; fix requires a new APK.

### 2026-12-26 14:42 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Full commit gate passed after replacing two unsupported test matcher typings and keeping the manifest schema private.
