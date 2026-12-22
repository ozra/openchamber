---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-21 13:06
complexity: small
estimated_effort: 0.5 dev-days
ended: 2026-12-22 09:21
---
# Validate and publish the pending fork changes with their tickets

## Goal
Oscar requested all pending edits committed and pushed, grouped by feature where practical, with ticket records included as a standing rule. Preserve the existing optional Skyfall UI type-check guard. Resolve new check:changed findings without weakening checks or changing deployed behavior. Verify origin/main and a clean checkout.

## Background
The checkout contains one unpushed commit and several concurrent changes. The shortcut and editor changes share an English settings file.

## Requirements
Separate independent changes, keep the ticket files with their code and use a normal push to the fork.

## Acceptance criteria
- [ ] Full change gate passes. Remote main matches the local tip and all pending files are accounted for.

## Out of scope
Deployment and acceptance of unrelated features still in review.

## Comments

### 2026-12-21 13:07 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=ready; complexity=small; estimated_effort=0.5 dev-days; depends_on=[].

### 2026-12-21 13:10 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Grouped the shortcut, editor and instruction history, and tooling changes. The first gate found lint and size violations and the dead-code check exhausted the default Node heap. Moved design reasons into module docs, shared the session-files guard and parsed SQLite timestamps with Zod. Focused UI and helper tests passed, server tests 44 passed and 1 skipped. Review noted the existing optional memory guard is scoped to the UI package. Kept the root workspace command unchanged because the guard limits only UI checking. Oscar requested that ticket files always accompany their changes; recorded this in MAKEDONE.md.

### 2026-12-21 13:15 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Full bun run check:changed passed with Node 24.22.3 and NODE_OPTIONS=--max-old-space-size=5504, including dead-code analysis. Verified source checksums and ticket grouping. Keyboard e4b9874e10, shared editor and history efc3fcfc12, plus tooling and ticket policy. Publish with the existing picker and mobile menu commit to origin/main. No service changes.

### 2026-12-21 13:15 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=review.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar requested closure. The push to origin/main was verified at 877ee69c4c with a clean checkout. The standing ticket inclusion rule is in _makedone/MAKEDONE.md. Keep this record as history of the completed gate fixes and push.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
