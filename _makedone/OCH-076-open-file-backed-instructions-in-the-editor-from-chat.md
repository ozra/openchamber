---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-12 20:14
complexity: large
estimated_effort: "3"
---
# Open file-backed instructions in the editor from chat

## Goal
Give each verified local instruction source a separate editor action, beside the row disclosure. Reuse normal file editor permissions and navigation. Open the live file, without altering recorded text. Support desktop and mobile.

## Background
OCH-074 displays historical instruction text. Editing must target the current file, never the displayed snapshot.

## Requirements
- Use the shared chat-wide setting and editor action from OCH-079, including global files outside the workspace. Privileged access is separate (OCH-078).
- Use a separate, keyboard-accessible file action that does not toggle the disclosure. Preserve path context when filenames repeat. Reuse the existing editor, with server-side authorization of the authenticated human and the selected source on open and save.
- Only offer actions for verified file sources. Never treat arbitrary prose, diff headers, URLs or bundled templates as authority to open local paths.
- Fail quietly for missing, moved or inaccessible files. Never create a replacement automatically.

## Acceptance criteria
- [ ] Open a recorded workspace AGENTS.md from a collapsed row on desktop and mobile; confirm expansion still shows recorded text. Test denied paths, identical basenames and absent files.
- [ ] A non-file row does not offer a file action. Opening does not save, change the instruction snapshot or send a model request.
- [ ] With editing enabled, a global agent file opens outside the workspace without giving the model or tools new access. Disabling access also blocks a save from an already open tab. Changed targets and conflicting on-disk edits are detected.

## Out of scope
- Changing mobile rail visibility or automatically saving edits.

## Comments

### 2026-12-12 22:58 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-12 22:58 · oscar

Set status=in-progress.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Instruction edit action available for recorded paths and verified matching Markdown agent sources. Separate disclosure and editor tested. Pending user acceptance.
