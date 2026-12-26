---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-25 08:37
complexity: small
estimated_effort: "0.5"
ended: 2026-12-26 14:05
---
# Keep spacing and relative line density on each device

## Goal
Adjust the existing spacing control down to 25% with its square root curve, stronger line adjustment and independent relative line density. Both local, no presets. Verify live changes, reload, reset and isolation between clients.

## Requirements
Use the shared Appearance controls and existing local UI store. Keep saved local spacing and ignore old server preferences. Apply a stronger line adjustment to chat and UI text with whole pixel rounding. Higher relative density tightens lines.

## Acceptance criteria
- Both values survive a reload and stay off the server. Two mobile profiles can differ.
- At 25% spacing the padding scale is 0.5. Relative density changes line height alone. Each reset restores 100%.

## Out of scope
Presets and theme changes.

## Comments

### 2026-12-25 08:39 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set complexity=small; estimated_effort=0.5; status=ready.

### 2026-12-25 08:39 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=in-progress.

### 2026-12-25 08:51 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Both controls accept typed values and one-point steps on mobile. Spacing ranges from 25 to 200, relative density from 75 to 125. Kept the accepted phone geometry at 100 until a different default is approved. The drawer and transcript gutters taper from 2 px to zero and expand to about 12 px. Paragraph and group gaps scale; the 28 px compact target, header, safe areas and composer docking stay in place. Review found stale tabs could overwrite local changes. Dedicated keys now take precedence over the legacy UI snapshot. VS Code webview isolation needs separate verification.

### 2026-12-25 08:51 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Chromium mobile viewport verified direct entry, 37 to 36 by tapping minus, 25/85 across a second tab and reload, a separate profile at 100/100, and resets. CSS probes measured matching drawer and chat gutters of 0, 2 and 11.94 px at 25, 100 and 200. Focused UI, server (Vitest) and VS Code settings file tests passed, one server skip. Physical phone acceptance and deployment pending.

### 2026-12-25 08:51 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=review.

### 2026-12-25 09:42 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Built with the host wrapper. Confirmed the local density key in the staged UI. UI-only dry run passed on PID 1619 with 1411 files and 147 assets to retain. No exchange yet. New clients ignore any legacy server density and save locally; server-side cleanup can wait for the next standard restart.

### 2026-12-25 17:54 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=in-progress.

### 2026-12-25 17:54 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Firefox Android screenshot at 43% spacing and 75% relative line density shows clipped Appearance values and stepper buttons. Keep shared number input controls tall enough for the touch targets and text at minimum spacing. No change to the density curves.

### 2026-12-25 17:59 · GPT-6.3 Astra (ses_d51ab785dffeY05oRGgf3qQzSk)

UI-only run och-deploy-OCH-104-20261225-185143-161cf93397ea1ef5. Swap wrapper exited 0. At 17:58:51 UTC the supervisor kept the swap and exited 0. Local OpenChamber :3096 returned HTTP 200. Direct shared OpenCode passed. Public OpenChamber returned HTTP 200, report only. PID 1619 stayed unchanged and served hashes matched all 10 paths. The log does not list mobile and web paths separately. No recovery needed. The Firefox Android clipping report at 43% spacing and 75% relative line density remains open.

### 2026-12-25 18:03 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Reproduced at 43/75 in a mobile Chromium viewport: 21 px wrapper around 36 px inputs. All five Appearance steppers now fit at 25, 43, 100 and 200 percent, with 36 px controls and room for borders. Attached the browser regression check. Final UI build and dry run passed. Firefox Android confirmation pending.

### 2026-12-25 18:03 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Set status=review.

### 2026-12-25 18:07 · GPT-6.3 Astra (ses_d53b25db2ffePeDSG421yG00B4)

Oscar replied LGTM on Firefox Android. Supervisor recorded and verified acceptance; deferred rollback cancelled. Optional checks pending choice.

### 2026-12-25 18:12 · GPT-6.3 Astra (ses_d519f3851ffesjfBojBqRksr0P)

UI-only deployment och-deploy-OCH-104-20261225-190506-70ec798a4621b5d4. Swap wrapper exited 0. At the 18:12:13 UTC deadline, local OpenChamber :3096 returned HTTP 200, direct shared OpenCode passed, and public OpenChamber returned HTTP 200 (report only). PID 1619 stayed unchanged. Served hashes matched all 10 probes, including web and mobile entry modules. The supervisor kept the swap under existing operator acceptance and exited 0. No recovery ran or is needed.

### 2026-12-26 14:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Closing after recorded Firefox Android LGTM and density checks; separate VS Code verification remains open.

### 2026-12-26 14:05 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Set status=done; moved to done/.
