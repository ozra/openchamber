---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-22 22:29
complexity: medium
estimated_effort: "1"
---
# Notify source builds when the fork has new commits

## Goal
Tell friends running source builds when to pull and rebuild.

## Background
Release version checks miss commits between releases. Oscar selected web and desktop builds.

## Requirements
Compare the running build commit to ozra/openchamber main. Reuse polling, the sidebar badge and About directly because they already own update state and actions. Share comparison logic. Offer a link to changes, no automatic installs.

## Acceptance criteria
- [ ] A newer commit triggers the badge even at the same version. Pulling alone does not clear it.
- [ ] A current build shows no update. A failed comparison does not claim freshness.
- [ ] Web and desktop offer rebuild guidance without upstream installation.

## Out of scope
Automatic pull, rebuild or deployment.

## Comments

### 2026-12-22 22:32 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set complexity=medium; estimated_effort=1; status=ready.

### 2026-12-22 22:32 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-22 22:43 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Reproduced the release-only response in the web route. Built the server into an isolated directory and verified current, behind across a 1,200-commit merge and offline outcomes with simulated GitHub responses. The desktop agent verified headless Electron checks and refusal to install. No packaged desktop or live GitHub check yet.

### 2026-12-22 22:46 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Fixed a review finding: public Vite assets now omit unpublished revisions. Verified public output and seven focused tests. Fork detection no longer depends on the deleted engineering guide. Docker builds without checkout metadata show unknown.

### 2026-12-22 22:55 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.

### 2026-12-22 22:55 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Fixed the review finding about failed upstream checks showing fork instructions. Regression test, workspace type-check, lint and isolated production web and server builds pass. Both builds carry the same published revision. Chromium verified the badge, About, comparison link and status transitions using simulated GitHub results. Pending user acceptance. No deployment.

### 2026-12-23 13:27 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-23 13:27 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Deployment preflight: the source server reads the Vite public stamp. With local commits ahead of origin the stamp is unknown and the checker skips even after publication. Preserve privacy and let the existing comparison identify this build when published.

### 2026-12-23 13:32 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

An unpublished Vite build now carries a digest and can recognize its commit once it appears in the latest 20 published commits. Eight focused tests passed and the staged fingerprint resolved the public tip without claiming freshness.

### 2026-12-23 13:32 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.
