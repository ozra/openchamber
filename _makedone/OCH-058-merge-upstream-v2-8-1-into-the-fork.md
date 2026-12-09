---
status: in-progress
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-052, OCH-051]
created: 2026-11-29 09:43
complexity: large
estimated_effort: "2"
---
# Merge upstream v2.8.1 into the fork

## Goal
Fork is at upstream v2.5.0 (merge base ad73d11a6, 2026-10-19); upstream/main is 2811 commits ahead (v2.8.1, 2026-11-28). Merge upstream/main into main, keep every fork ticket (OCH-001..OCH-052) working, and port fork changes into upstream's split composer modules (333c219b5) and TypeScript dictation server. Build and verify the candidate, then record any remaining composer issues from user testing. Upstream has composer performance, undo, caret and dictation fixes.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-11-29 09:43 · Claude Code (claude-opus-5-5)

Oscar approved merging upstream first, testing the result, and then recording remaining composer issues. Resolve and validate the merge in a separate worktree.

### 2026-11-29 09:43 · Claude Code (claude-opus-5-5)

Set status=in-progress; complexity=large; estimated_effort=2; depends_on=[]; related=["OCH-052","OCH-051"].

### 2026-11-29 10:27 · GPT-6.2 Sol

The merge candidate targets upstream/main c3032207b (69 commits after tag v2.8.1). The settings and locale changes pass 89 focused UI tests and 82 server settings tests. Regenerated settings registries are byte-identical. OpenCode 2.4.2 started and served the session list from an isolated copy of a 2.0.32 database. It applied 14 additional migrations, so rolling back only UI assets does not restore compatibility with 2.0.32. Composer, dictation, chat and sidebar conflict resolution remained in progress.

### 2026-11-29 22:46 · GPT-6.2 Sol

The merge candidate passed the combined validation gate. See OCH-059 for the gate and focused test results.
