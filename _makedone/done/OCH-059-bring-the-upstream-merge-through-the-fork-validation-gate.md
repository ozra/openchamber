---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-058]
created: 2026-11-29 10:38
complexity: large
estimated_effort: "2"
ended: 2026-12-04 08:27
---
# Bring the upstream merge through the fork validation gate

## Goal
Unblock OCH-058 by making the staged candidate pass the upstream validation gate without dropping fork behavior or relaxing checks.

## Background

The merge candidate targets upstream `c3032207b` (v2.8.1 plus 69 commits). All conflicts are resolved and workspace type-checks pass. `check:changed` against the upstream merge parent rejects the ported dictation server code, existing fork patterns under upstream's newer ratchet, and eight oversized modules. Knip ran out of its default Node heap.

## Requirements

- Adapt the dictation server to the upstream lint rules. Parse external messages at the boundary and retain non-obvious design decisions in module docs.
- Resolve the reported ratchet and size findings without changing fork behavior. Extract focused modules where needed; preserve the ownership and cleanup of behavior-critical effects and timers.
- Retry Knip with a bounded heap within host headroom. Keep the lint, ratchet, and file-size rules enabled at their current severity.

## Acceptance criteria
- [ ] `bun run check:changed --base <upstream-merge-parent>` passes on the finished candidate with the repository-pinned Bun version.
- [ ] Focused tests pass for the affected dictation, composer, timeline, settings, and sidebar behavior.
- [ ] The candidate is ready for the OCH-058 build and acceptance test.

## Out of scope

Publishing, production swap, live OpenCode upgrade, and production database migration.

## Comments

### 2026-11-29 10:57 · GPT-6.2 Sol

Set status=ready; complexity=large; estimated_effort=2.

### 2026-11-29 10:57 · GPT-6.2 Sol

Set status=in-progress.

### 2026-11-29 11:01 · GPT-6.2 Sol

Knip completed with no dead-code findings using NODE_OPTIONS=--max-old-space-size=4096 on the staged merge candidate. It printed configuration hints only. The final gate will rerun it after the lint and file-size fixes.

### 2026-11-29 22:41 · GPT-6.2 Sol

The combined validation gate passed against c3032207b with Bun 1.4.5 and a 4 GiB Node heap: workspace type-check, lint, Knip, ratchet, and size limit. The final focused timeline run passed all 59 tests, including rail keyboard navigation and history prepend. Independent review of settings and timeline changes is pending.

### 2026-11-29 22:46 · GPT-6.2 Sol

Independent review caught a late transcript attachment issue that could leave the timeline rail without wheel and layout listeners. The rail now mounts with the visible transcript. The focused navigation test covers wheel forwarding, and the full gate passed again after the fix.

### 2026-11-29 22:46 · GPT-6.2 Sol

Set status=review.

### 2026-12-04 08:27 · OpenCode (GPT-6.2 Sol)

Set status=done; moved to done/.
