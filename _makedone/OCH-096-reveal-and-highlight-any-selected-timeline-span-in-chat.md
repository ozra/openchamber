---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
complexity: medium
estimated_effort: "1"
related: []
created: 2026-12-22 12:32
---
# Reveal and highlight any selected timeline span in chat

## Goal
Jump directly to the selected span, leaving ordinary scrolling passive.

## Background
An AGENTS.md read stayed buried after selection. The rail matched a different marker than native chat. Extend the shared navigation and native row contracts directly, preserving the existing grouping and scroll ownership.

## Requirements
Open containing folds and the selected disclosure, align and briefly highlight the exact target. Do not trigger file actions or change scrolling defaults.

## Acceptance criteria
- [ ] Select an instruction hidden in a group and see its text and highlight without a second click.
- [ ] Select text, reasoning, prompts and tools, including different parts of a single message.
- [ ] Scrolling alone leaves groups closed.

## Out of scope
Changing which groups start collapsed or expanding them during ordinary scrolling.

## Comments

### 2026-12-22 12:36 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Set status=ready.

### 2026-12-22 12:36 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Set status=in-progress.

### 2026-12-22 12:49 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Reproduced the closed instruction after a rail click. Selection now resolves the message and part against committed virtual rows, opens containing folds and invokes only the native reveal action. Fixed both review findings with reproductions: folded reports now match their part IDs and selecting one group leaves sibling groups closed. The desktop and touch navigation fixture passes, including scroll without selection. The same 31 assistant and 1 tool markup parity failures reproduce with native navigation changes removed, including color mismatches.

### 2026-12-22 12:52 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Chromium with a virtualized MessageList and real timeline: scrolled away, clicked the hidden read once, observed the expanded recorded text 50px below the viewport top with the selection animation active. UI type check and focused lint passed. 35 navigation, rail and fold tests passed. No deployment. Pending Oscar’s acceptance.

### 2026-12-22 12:52 · OpenCode (GPT-6.3 Astra, ses_d6f5866b9ffe5xXfsErzlnSs2D)

Set status=review.
