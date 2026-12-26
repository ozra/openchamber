---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-12 22:43
complexity: large
estimated_effort: "3"
ended: 2026-12-26 14:05
---
# Make the chat rail device-specific and add a compact mobile timeline

## Goal
Use a per-device rail choice. When Timeline is enabled on mobile, render thin spans for visualization and tap navigation without hover cards or text previews.

## Background
Both rail fields are currently profile preferences split by surface. The shared navigation hook hides both rails on mobile regardless of the choice.

## Requirements
- Persist rail enablement and kind on the individual device/browser. Preserve existing desktop choice on migration. Never propagate a later change to other devices.
- Reuse desktop span projection and navigation. Mobile Timeline shows thinner marks with a usable touch area, no previews, labels over chat, hover map or long-press popup. Support both tap to jump and continuous drag to scrub. Keep accessible labels and avoid taking over normal chat scrolling.
- Leave desktop interactions unchanged. Do not silently enable an unsupported mobile navigator mode.

## Acceptance criteria
- [ ] Two phones and a desktop can select different rail states and keep them after reload. Turning one off has no effect on the others.
- [ ] On a narrow viewport, tap a span to reach the intended row, including a folded instruction. Normal chat swipes and taps work. No preview appears on touch or long press.
- [ ] Dragging within the rail moves through the conversation continuously. Release or cancellation ends scrubbing; dragging outside the rail still scrolls normally.

## Out of scope

## Comments

### 2026-12-12 22:58 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-12 22:58 · oscar

Set status=in-progress.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Local rail settings, compact mobile spans and tap/drag navigation implemented. Integrated navigation passes with reconstruction row first. Pending physical-device acceptance.

### 2026-12-25 17:57 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=in-progress.

### 2026-12-25 17:57 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Oscar requests a flush end edge on the mobile timeline. Browser reproduction measured 8 px outside the track and 17.5 px outside the frame. Remove both gaps, retain the 36 px tap region, keep failure markers visible, mirror in RTL and preserve desktop geometry.

### 2026-12-25 18:03 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Measured flush mobile track and frame in both directions. Reserved width 44 to 36 px with 36 px touch area. Desktop offset stays 12 px. Review caught a failure dot resolving to the prompt lane. Reproduced the lane lookup and centered dots on their tool lane. 37 focused tests passed. Confirmed the fix in the rebuilt staged bundle. UI-only preflight passed.

### 2026-12-25 18:03 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=review.

### 2026-12-25 18:05 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

UI-only swap with the mobile number control fix. Verified that the live server returns the rebuilt rail bundle byte for byte. Phone acceptance pending.

### 2026-12-25 18:07 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Oscar accepted the mobile outer edge and noticed the larger gap on the chat side. Measured mobile track still 36 px; frame inset fell from 17.5 to 0 while reserved width fell from 44 to 36. This moves 9.5 px of empty space to the inside in the test viewport. No further layout change yet.

### 2026-12-25 18:12 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Oscar chose a device-local mobile Timeline width control in Chat with 1 px steps, 14 px default. Scale visible lanes and touch width together. Chat side gap 3 px at 25% density, 6 px at 100%; keep outside flush. Keep desktop unchanged. Use shared rail and local density storage; no new timeline data or gestures. Verify minimum, default, custom width, persistence and RTL.

### 2026-12-25 18:12 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=in-progress.

### 2026-12-25 18:20 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Mobile Timeline width 10–36 px, default 14. Chromium verified 3 px gap at 25%, 6 at 100%, flush LTR/RTL, earlier button sizing, typed entry, step, reload and reset. Review found 10 px overlap at 52rem with maximum rail. Reproduced and fixed both centered widths; attached check passed on staged CSS. Focused rail, navigation, registry, persistence, settings tabs and mobile controls passed. ChatSettings has one pre-existing privileged editing copy assertion failure, confirmed against pre-change files. UI-only preflight passed. Awaiting swap approval.

### 2026-12-25 18:20 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=review.

### 2026-12-25 18:23 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Oscar accepted the deployed mobile timeline width and spacing. Supervisor verified acceptance. Optional checks pending choice.

### 2026-12-25 18:29 · GPT-6.3 Astra (ses_d518fff3bffeKSaX7sOZ7yCVle)

UI-only run och-deploy-OCH-077-20261225-192144-54b09865c3224d3e. Swap wrapper exited 0. At 18:28:51 UTC the supervisor kept the operator-accepted swap and exited 0. PID stayed at 1619 and all 10 served hashes matched, including mobile and web entry assets. Local OpenChamber :3096 returned HTTP 200 throughout, 0.003 s at deadline. Direct shared OpenCode passed throughout, 0.069 s at deadline. Public OpenChamber returned HTTP 200 throughout, 0.053 s at deadline, report only. No recovery ran. No operational follow-up needed.

### 2026-12-26 14:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Closing the accepted phone timeline width and spacing work. Previously recorded UI and device checks stand; no additional device coverage claimed.

### 2026-12-26 14:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=done; moved to done/.

### 2026-12-26 14:08 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Review corrected marker hit testing in both directions: map coordinates through the body zoom before comparing with layout pixels.
