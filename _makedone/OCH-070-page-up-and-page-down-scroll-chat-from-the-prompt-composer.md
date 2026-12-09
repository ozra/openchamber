---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-04 08:22
complexity: small
estimated_effort: "0.25"
---
# Page Up and Page Down scroll chat from the prompt composer

## Goal
In the web app, route unmodified Page Up/Down to the active chat transcript while the prompt composer has focus. Reuse OCH-007 timeline paging, including overlap, older-history loading and live-follow. Check with a long chat and multiline draft: both keys scroll without moving composer focus, caret or selection. Leave modified chords, other editors and active text composition alone. No global interception. Follow-up to OCH-007 under the keyboard scope in OCH-013.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-12-04 11:05 · OpenCode (GPT-6.2 Sol)

Oscar confirmed plain Page Up/Down in the live web composer still moves the caret instead of scrolling the transcript. The deployed shadow/menu bundle did not include this shortcut. Maintain the existing scope: route plain keys from the prompt composer only; preserve focus, selection and other edit fields. Awaiting implementation go.

### 2026-12-04 11:19 · OpenCode (GPT-6.2 Sol)

Set status=in-progress; depends_on=[]; complexity=small; estimated_effort=0.25.

### 2026-12-04 11:58 · OpenCode (GPT-6.2 Sol)

Staged with OCH-067. Reproduced the composer taking Page Up on the live baseline. CodeMirror now hands plain page keys to the prompt before its own explicit movement bindings, and the regular web composer routes them to the transcript controller. In staged Chromium light and dark, once the long fixture finished settling, Page Up moved 571 px in a 672 px viewport, Page Down returned to the bottom, and draft, selection and focus were unchanged. An unrelated textarea did not have its Page Up intercepted. During cold-open settling, one early key was consumed before the viewport moved away from the bottom. 52 focused tests passed. No live swap.

### 2026-12-04 11:58 · OpenCode (GPT-6.2 Sol)

Set status=review.

### 2026-12-07 19:01 · OpenCode (GPT-6.2 Sol)

Oscar reports that Page Up/Page Down still do not scroll the chat. The running build predates the tested fix, so this report does not retest the candidate.

### 2026-12-07 19:02 · OpenCode (GPT-6.2 Sol)

Oscar asked to bring the Page Up/Page Down fix live too. Include it in the next approved deployment and verify the composer shortcut against the live build. No swap yet.

### 2026-12-07 19:24 · OpenCode (GPT-6.2 Sol)

Included in the final prepared OpenChamber bundle alongside OCH-072 and the previously staged timeline follow-up. Focused composer integration tests passed on this source; no live swap yet.
