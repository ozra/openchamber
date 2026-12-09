---
status: in-progress
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-058]
created: 2026-11-30 14:25
complexity: small
estimated_effort: "0.25"
---
# Fix desktop crash in TanStack sidebar virtualizer

## Goal
The desktop bundle crashes with `ReferenceError: flat is not defined`. The checked-in TanStack patch adds a guard but leaves the original single-lane allocation guard intact in the installed output. Repair the patch, verify a clean frozen install and both module entrypoints, and test the desktop sidebar on the single-lane path. Mobile still loads.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-11-30 14:25 · GPT-6.2 Sol

Set related=["OCH-058"].

### 2026-11-30 14:26 · oscar

Set status=ready; complexity=small; estimated_effort=0.25.

### 2026-11-30 14:26 · oscar

Set status=in-progress.

### 2026-11-30 14:34 · GPT-6.2 Sol

Reproduced the malformed upstream patch with a fresh Bun 1.4.2 cache. The unmodified patch applies correctly with pinned Bun 1.4.5. Corrected the hunk offsets and removed a comment-only hunk. A fresh frozen install and single-lane ESM and CJS rendering passed. Chromium at 1440×1000 rendered seven virtualized sidebar rows without an uncaught error or error boundary.

### 2026-11-30 14:37 · deploy supervisor

The release served the corrected TanStack virtualizer bundle.
