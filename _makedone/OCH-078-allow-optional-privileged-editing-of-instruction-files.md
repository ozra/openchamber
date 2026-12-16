---
status: in-progress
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
---
# Allow optional privileged editing of instruction files

## Goal
Separate opt-in for human-initiated privileged editing of verified file-backed instructions, with explicit authorization, no agent access and a narrowly scoped server boundary. Requires a separate security decision before implementation.

## Background
This now applies to all local chat file references under OCH-079, including the instruction rows in OCH-076. A service capable of writing arbitrary system files would effectively grant root to a browser session.

## Requirements
- Independent off-by-default server policy for privileged editing, separate from normal editing. Prefer existing authenticated sessions without repeated password prompts. Require explicit human intent for the exact target and operation; no silent fallback to elevated access.
- Limit to server-verified eligible file references, never arbitrary client paths, shell commands or unverified model-provided filenames. No new privileges for agents or extensions. No passwords in chat, logs, stored settings or client-side code.
- Show the full canonical path and a persistent privileged indicator throughout editing, plus “Outside working directory” when applicable. Confirm each outside save; no second prompt inside. Reject changed targets, stale edits and revoked access. Fail closed if no safe mechanism exists.

## Acceptance criteria
- [ ] Default configuration grants no privileged reads or writes. A forged request, stale approval, changed symlink or unrelated system file cannot trigger privileged access.
- [ ] An authorized Save writes only the displayed target and requires confirmation outside the working directory. Cancellation and failed checks leave the file unchanged and preserve the draft.

## Out of scope
- General root file manager, unrestricted sudo, or changing host privilege policy without separate approval.

## Comments

### 2026-12-12 22:58 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-12 22:58 · oscar

Set status=in-progress.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Partial: separate preference, explicit elevated retry, and fixed host adapter implemented. No approved root-owned file policy helper installed; elevated edits unavailable. No sudoers or host alterations.
