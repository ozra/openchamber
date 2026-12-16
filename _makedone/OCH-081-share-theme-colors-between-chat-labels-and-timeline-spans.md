---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-13 10:18
complexity: large
estimated_effort: "3"
---
# Share theme colors between chat labels and timeline spans

## Goal
Use a single semantic color mapping for chat labels and matching spans. Separate instructions, system notices and delegated work. Default instructions to turquoise in Monozrakai, with safe fallbacks in other themes.

## Background
Instruction rows use muted text while their spans use the system color. Tool colors can diverge through rail-only lightness adjustment. The existing rail kind agent actually means assistant reply.

## Requirements
- Resolve one semantic theme color per event. Use that exact color for the label and solid span in both layouts. Remove stripes and dots on system-like spans. No independent rail lightness adjustment. Keep status indicators separate.
- Use hierarchical theme keys: user, assistant, instructions (system.provider, system.agent, rules, environment, tools, skills, plugin), delegation, tools, interaction, session, automation, integration. Resolve leaf to parent to theme fallback. Instruction changes inherit their source classification; added/changed/removed are markers, not colors.
- Delegation includes subagent launches, child sessions, handovers and their results. Background shell results retain tools.execute. Background execution is state, not a category.
- Attribute direct human answers, feedback, selections and manual permission decisions to user.* in the user lane and user color. Keep the question/request separate. Do not treat generated summaries, automatic approvals, timeouts, tool results or hidden synthetic user-role envelopes as human speech. Do not expose private answers or create artificial prompt turns.
- Separate tools.modify (existing pink/red) from tools.execute (yellow/gold), including shell, remote shell and code, in both Monozrakai variants. Update conflicting legacy per-tool mappings. Use the existing dark and light palettes as the reference.
- Configure Monozrakai instruction labels and spans with the same turquoise. Provide editable theme keys; avoid hardcoded colors in components.

## Acceptance criteria
- [ ] Check paired colors in both Monozrakai variants and a theme without these keys. Test delegated work lifecycle, system vs instruction and per-tool overrides.
- [ ] Check solid instruction spans, instruction change markers, distinct write/execute colors, and user-lane placement of direct answers without duplicating them or affecting turn navigation.

## Out of scope

## Comments

### 2026-12-13 19:49 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-13 19:49 · oscar

Set status=in-progress.

### 2026-12-14 11:57 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-14 11:57 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Implemented colors.conversation hierarchy, matching solid spans and labels, delegation, source-aware instruction updates, user response spans and contrasting execute/write colors. Only confirmed replies have spans; manual vs automatic permission replies are not distinguishable in the stored transcript. Typecheck, lint, focused tests and build passed; broader palette test still flags six existing Monozrakai Light contrast failures outside the changed roles.

### 2026-12-14 20:41 · OpenCode (GPT-6.3 Astra, ses_d89bcb4a6ffexEbJfF1Kj1vI0Q)

och-deploy-OCH-081-20261214-213410-56c76f8bf83488f7: swap wrapper exit 0. Supervisor kept swap at 20:41:17 UTC deadline, exit 0. No rollback or recovery needed. Local OpenChamber :3096 HTTP 200 (7 ms); direct OpenCode :4096 HTTP 200 (2 ms); public OpenChamber HTTP 200 (111 ms, report only). Direct listener unavailable on first probe, passed from 20:34:32 onward. Local and public OpenChamber timed out at 20:39:20 and 20:39:35 while direct OpenCode stayed healthy; both passed again from 20:39:47 through deadline. Safe to reload. Oscar to visually verify Execute labels and timeline spans against Monozrakai context meters (dark #FD971F, light #F1A948). Investigate if stalls recur.
