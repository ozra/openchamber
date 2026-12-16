---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-14 17:18
complexity: medium
estimated_effort: "1"
---
# Clear the commit gate for the deployed chat changes and push to main

## Goal
Preserve the deployed behavior while addressing new findings from bun run check:changed. Publish all application code, tests and module documentation to origin/main. Keep local ticket records, deployment notes and screenshots out of the code commit.

## Background
104 package files staged. HEAD and origin/main both at 9fe7a240e. Type checks, lint and dead-code checks passed. The mandatory ratchet and file-size checks blocked the commit.

## Requirements
- Move new settings and viewer registration out of oversized ChatSettings.tsx and runtime.ts. Isolate editor and instruction loading effects, move design comments into module docs, and remove the new conditional empty spread in TimelineRail.tsx. Do not weaken the gate.
- Preserve behavior, rerun affected tests and full gate. Commit with the implemented ticket IDs and push normally to origin/main. No force-push or deployment.

## Acceptance criteria
- [ ] Gate passes on the exact candidate. Remote main matches the new commit. No host-only records or screenshots included.

## Out of scope

## Comments

### 2026-12-14 17:19 · oscar

Set complexity=medium; estimated_effort=1; status=ready.

### 2026-12-14 17:19 · oscar

Set status=in-progress.

### 2026-12-14 17:24 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

76 focused tests passed. Full check:changed passed on the exact committed tree. Pushed 0e2ce137003d5f67bad359bccdf7d042d5cbc70e to origin/main and verified via git ls-remote. No deployment, ticket files or screenshots included.

### 2026-12-14 17:24 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.
