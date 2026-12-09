---
status: in-progress
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-01 13:33
complexity: small
estimated_effort: "0.25"
---
# Bring the crisp mobile styling to desktop and keep timeline text legible

## Goal
Extend the accepted Firefox Android styling to desktop: opaque surfaces, no backdrop blur, and no decorative shadows or fades over chat text where the mobile trial removed them. Preserve focus and meaningful surface boundaries. Confirm which timeline textboxes the report refers to; give affected boxes opaque theme-aware fills, clear text contrast and an edge where needed, without bringing back blur. Check light and dark themes, overlapping transcript content, and keyboard focus; compare scroll, sidebar open and warm switching before and after without assuming the phone speedup transfers. Confirm desktop browser versus native desktop scope before implementation. Follow-up to OCH-066.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-01 13:44 · oscar

Oscar confirms timeline textboxes are the rail hover previews and wants to defer the desktop styling work until he is back at a desktop. No implementation now; desktop browser vs native scope can be confirmed then.

### 2026-12-04 08:15 · OpenCode (GPT-6.2 Sol)

Oscar wants to remove the decorative shadows in chat view, especially the top fade that covers transcript text. Proposed first pass: remove the top transcript fade and any matching decorative edge fades or shadows that overlap messages. Keep focus rings, functional covers behind controls, and unrelated styling unchanged. Check that the first and last visible lines stay legible while scrolling in light and dark themes. Confirm which clients are in scope before implementation; the broader desktop restyle can stay deferred.

### 2026-12-04 08:16 · OpenCode (GPT-6.2 Sol)

Oscar confirmed that the narrow chat shadow removal should apply across all chat clients. Check each chat layout, including desktop, mobile, and the extension where applicable. Keep the broader desktop restyle separate from this first pass. Awaiting go before implementation.

### 2026-12-04 08:54 · OpenCode (GPT-6.2 Sol)

Set status=in-progress; depends_on=[]; complexity=small; estimated_effort=0.25.

### 2026-12-04 09:09 · OpenCode (GPT-6.2 Sol)

Built the narrow chat-only change together with OCH-071. An isolated Chromium comparison confirmed the top fade and bottom gradient are gone and the solid cover remains in desktop light and phone dark layouts. The broader desktop restyle and rail previews remained deferred at this point.

### 2026-12-04 11:05 · OpenCode (GPT-6.2 Sol)

Oscar accepts the chat shadow removal and reports that switching sessions on desktop feels snappier. This is a subjective observation, with no isolated timing result. Follow-up refinement: now that the transcript no longer fades under rail hover previews, increase the preview fill opacity so transcript text cannot interfere with reading. Prefer an opaque theme-aware fill and a subtle edge; consider a shadow on the preview alone only if the fill and edge do not provide enough separation. Check live overlap in light and dark themes. Do not restore the transcript fades.

### 2026-12-04 11:05 · OpenCode (GPT-6.2 Sol)

Set status=refine.

### 2026-12-04 11:19 · OpenCode (GPT-6.2 Sol)

Oscar approved one bundled test with OCH-070: show the conversation map when hovering the whole timeline track, including gaps, and modestly increase preview background opacity without shadow or blur. Keep the existing map visibility setting and span-specific card navigation.

### 2026-12-04 11:19 · OpenCode (GPT-6.2 Sol)

Set status=in-progress.

### 2026-12-04 11:58 · OpenCode (GPT-6.2 Sol)

Timeline follow-up is staged with OCH-070. Isolated Chromium in light and dark verified the map persists across gaps, opens after dwell directly over a gap, and closes on leaving the track. The sampled box fill rose from 77% to 87% opacity, and the span card uses 92% with no shadow or backdrop filter. No live swap.
