---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-22 22:56
complexity: small
estimated_effort: "0.25"
---
# Retire the shared design and fork difference summaries

## Goal
Keep proposed behavior in tickets and verified invariants in module documentation. Remove both summaries and repair active pointers outside the parent session scope.

## Background
The design mixes proposals with current behavior. The difference index describes a previous revision.

## Requirements
Check each claim against its implementation and existing owner. Keep unique design reasons with shipped code and proposed contracts with their feature tickets.

## Acceptance criteria
- [x] Both summaries are gone. Active references resolve and no proposed behavior appears as shipped.

## Out of scope
Source changes, historical records and the parent session's guide edits.

## Comments

### 2026-12-22 22:56 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d60084fb9ffeeloLEm7iNMD1GH)

Set complexity=small; estimated_effort=0.25; status=ready.

### 2026-12-22 22:56 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d60084fb9ffeeloLEm7iNMD1GH)

Set status=in-progress.

### 2026-12-22 23:00 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d60084fb9ffeeloLEm7iNMD1GH)

Removed both summaries. The ledger, decoration, Question, length mode and horizontal panel tickets own the proposed contracts. The rail, composer, column and sidebar docs now cover verified behavior. Checked implementation paths and 8 relative links. A fresh reader distinguished current markers and sizing from the proposals and found 2 stale Enter descriptions, now corrected. Only closed records refer to retired guides.

### 2026-12-22 23:00 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d60084fb9ffeeloLEm7iNMD1GH)

Set status=review.

### 2026-12-22 23:22 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Checked the consolidated guidance against the committed revision. Keep the two lines describing pending part-level navigation with that feature. Verified the active guide references and ticket structure.
