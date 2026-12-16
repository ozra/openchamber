---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-12 12:48
complexity: large
estimated_effort: "3"
---
# Show the currently reconstructed base prompt in instruction history

## Goal
Follow-up to OCH-074 after testing the existing viewer. Resolve the current agent or provider template from authorized server-side sources, using the current model, runtime version and available tool configuration. Label the row “Current reconstructed” and distinguish it from recorded history. Reuse the opt-in setting, collapsed instruction row, estimated token count and system span. Mark incomplete or unavailable resolution explicitly. Do not capture requests or modify model input.

## Background
The active epoch baseline excludes the separately resolved system prompt. The viewer must work on a cold open without observing a request.

## Requirements
- Place the row first, with the visible label “Current reconstruction · {provider}/{model}” and the selected agent. Explain that this reflects the current selection, not the original request. Identify custom agent overrides.
- Resolve against the runtime version without uploading session data or depending on a live capture. Distinguish missing templates, uncertain tooling and plugin changes; never silently substitute a generic template.
- Reuse the optional server module and shared chat/rail rendering. Keep the existing baseline and later notices usable when resolution fails.

## Acceptance criteria
- [ ] Changing the selected model or agent updates the row without sending a prompt. Reopening on another client with the same selection yields the same result.
- [ ] Cover custom override, built-in template, unsupported versions and disabled mode. No prompt or cache mutation.

## Out of scope
- Historical reconstruction, tracing requests or changing mobile rail visibility.

## Comments

### 2026-12-12 22:58 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-12 22:58 · oscar

Set status=in-progress.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Built the selected model and agent reconstruction with pinned OpenCode 2.4.2 templates, custom override lookup and explicit limitations. Workspace type-check, server/UI lint, focused tests and production build passed. Awaiting live acceptance.

### 2026-12-12 23:25 · oscar

Detached deploy och-deploy-OCH-075-20261213-001747-b5f8e07e1a40c85e: swap wrapper exit 0. Local OpenChamber :3096 returned HTTP 200 throughout. Direct OpenCode :4096 had no authenticated listener on the first probe, then returned HTTP 200 from the next probe (+15s) onward. Public OpenChamber returned HTTP 200 throughout (report only). Both local checks passed at the seven-minute deadline (2026-12-12 23:24:58 UTC); supervisor kept the swap and exited 0. No rollback or recovery needed. No deploy-health follow-up indicated.
