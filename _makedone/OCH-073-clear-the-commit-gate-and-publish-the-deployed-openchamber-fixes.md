---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-09 13:17
complexity: medium
estimated_effort: "0.75"
---
# Clear the commit gate and publish the deployed OpenChamber fixes

## Goal
Publish the tested OpenChamber source and app-development tickets so the other machine can update, while keeping machine operations private.

## Background

The Dec 7 bundle was accepted. It was built from a working tree with changes that GitHub `main` does not yet have. The local branch already has a validated upstream merge and earlier dictation work.

## Requirements

- Preserve the behavior of the accepted bundle. Record the current local source and Git history so the cleanup is reversible.
- Clear the pre-commit gate without weakening it. Rerun Knip with the validated 4 GiB Node heap when host memory allows. Address the three ratchet findings and the five files that grew past the limit through focused behavior-preserving changes.
- Keep app-development tickets with the source. Keep machine-specific operations in the host records, and omit the transient bug-report screenshot from Git. Preserve the written reproduction.
- Prepare an isolated candidate based on public `origin/main`, retaining the validated upstream history and app changes. Review all new history and the resulting diff for private operational notes. Preserve the original local branch and use a normal fast-forward push.
- GitHub `main` is the single maintained source. The isolated candidate exists only to validate and publish that `main`; do not publish or maintain a parallel release branch.

## Acceptance criteria
- [ ] The gate passes on the exact candidate to publish.
- [ ] A clean checkout builds and focused checks confirm the deployed sidebar, composer, timeline and phone fixes work as before.
- [ ] GitHub `main` contains the validated app changes and app-development tickets. The pushed commit is verified against the remote.
- [ ] Original local history and host-only records remain intact. The running service is unchanged.

## Out of scope

- Updating installations or changing product behavior.

## Comments

### 2026-12-09 13:23 · OpenCode (GPT-6.2 Sol, ses_dae238ac0ffeDMxvTtjeJffQWS)

Set status=in-progress; depends_on=[]; complexity=medium; estimated_effort=0.75.

### 2026-12-09 13:38 · OpenCode (GPT-6.2 Sol, ses_dae238ac0ffeDMxvTtjeJffQWS)

The frozen lockfile installed successfully. The full commit gate passed after building SDK types: type-check, lint, Knip, lint ratchet and file size. The isolated production UI build passed. Chromium verified In work identity and child disclosure on desktop and a 390 px touch viewport; 35 focused composer, sidebar and overlay tests passed. App-development tickets retain reproduction and acceptance evidence. Host procedures and temporary captures are excluded from the public tree.

### 2026-12-09 13:38 · OpenCode (GPT-6.2 Sol, ses_dae238ac0ffeDMxvTtjeJffQWS)

Set status=review.
