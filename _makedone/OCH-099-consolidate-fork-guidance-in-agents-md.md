---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-22 22:44
complexity: small
estimated_effort: "0.25"
---
# Consolidate fork guidance in AGENTS.md

## Goal
Move the fork engineering guide into "Working in this repository", update active pointers and remove the old file.

## Background
Two required guides duplicate the English locale rule and give different advice for settings text.

## Requirements
Keep one always-applicable section in the root guide. Minimize mobile and web checks before preview and require a full green suite before every push.

## Acceptance criteria
- [x] Active instructions and tickets point to the consolidated rules. Verify a fresh agent can apply them.
- [x] A preview needs only focused proof. An incomplete or failed full suite blocks a push.

## Out of scope
Historical ticket records and upstream skills.

## Comments

### 2026-12-22 22:44 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set complexity=small; estimated_effort=0.25; status=ready.

### 2026-12-22 22:44 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-22 22:46 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.

### 2026-12-22 22:46 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Moved fork rules to AGENTS.md, removed the separate README, fixed current ticket and guide references and retained historical records. A fresh agent located the correct settings label dictionary, per-surface persistence, testing and acceptance rules. No stale live references. mdo check OCH passes.

### 2026-12-22 22:55 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-22 22:55 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Oscar requested always-applicable repository guidance, minimal time to screen for mobile and web changes, and a mandatory full green suite before every push.

### 2026-12-22 22:56 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.

### 2026-12-22 22:56 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Verified the new always-applicable rules with a fresh agent. It selected a focused mobile gesture check before preview, the changed-source gate before committing and the full root suite on the exact revision before push. It correctly blocked a push on an unrelated test failure. Active heading references and mdo check OCH pass.

### 2026-12-22 23:22 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Verified the root test script, mobile and web preview rule, approval boundaries, and settings defaults. Replaced summaries of proposed cross-view contracts with links to their owning tickets. Oscar authorized committing verified documentation.
