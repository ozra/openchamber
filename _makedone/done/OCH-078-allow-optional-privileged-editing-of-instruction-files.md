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
ended: 2026-12-22 09:21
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

### 2026-12-20 15:55 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar supplied both errors for /opt/AGENTS.md. Confirmed root:root 0644 under root-owned 0755 /opt and no /usr/local/libexec/openchamber-edit-file on skyfall. The elevated setting offers a retry but no host helper is installed. No privilege changes made.

### 2026-12-20 16:04 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Approved by Oscar: use the existing passwordless sudo policy and a dedicated root-owned helper, no second file allowlist. Retain the signed-in browser, opt-ins and session reference on both operations, and require explicit confirmation on every privileged save, even inside the working directory. No sudoers changes. Web and hosted mobile browser sessions only. No desktop, VS Code, paired, space, enterprise or guest elevation. Reproduced privileged-unavailable on /opt/AGENTS.md.

### 2026-12-20 16:17 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Implemented explicit confirmation for every elevated save, validated on both sides. Protocol 2 root-owned Python helper installed under SKYF-040. Fixed both review findings: reject default ACL before writing, and recheck service before staged rename. Verified in isolated signed-in Chromium with /opt/AGENTS.md open only and a disposable root-owned file for cancellation, save and mode preservation. Verified reopen, missing confirmation and stale rejection via API. Six helper tests, UI editor and 16 Linux route tests pass; Windows-only test skipped. UI/server types, focused lint and deployment build pass. 334 added lines including 136 test lines and 33 guard lines. Awaiting live restart and user validation.

### 2026-12-20 16:17 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Set status=review.

### 2026-12-20 16:25 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Approved standard swap och-deploy-OCH-078-20261220-172251-e26331120b88baed missed its 60s startup check, wrapper exit 2. Rollback restored the preceding UI and started a healthy new server from the checkout. Local health and authenticated shared OpenCode both confirmed port 49374. Detached child reporting failed. Preparing the UI-only recovery.

### 2026-12-20 21:52 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Approved UI-only recovery succeeded 21:51:57 UTC, deployment och-deploy-OCH-078-20261220-225151-8e3699fd7599bcbd. PID 499903 unchanged, 10 served hashes matched, initial health probes passed. Awaiting live Jeeves verification.

### 2026-12-20 21:59 · OpenCode (GPT-6.3 Astra, ses_d6a8f6e18ffe7sxgtjUEo3mI2e)

The supervisor kept the UI-only swap for och-deploy-OCH-078-20261220-225151-8e3699fd7599bcbd at the 21:58:57 UTC deadline. Wrapper and supervisor both exited 0. PID 499903 stayed unchanged and served UI hashes matched on all 10 checked paths. Local OpenChamber :3096 returned HTTP 200 in 5 ms. Direct shared OpenCode passed in 80 ms. Public OpenChamber returned HTTP 200 in 97 ms, report only. No recovery or deployment follow-up needed. Editor acceptance remains separate.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar accepted the work and requested closure of all remaining tickets in the batch.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
