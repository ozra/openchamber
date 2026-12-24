---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-24 08:58
complexity: medium
estimated_effort: "1"
---
# Number fork publications from orc1

## Goal
Give each successful main push a persistent number starting at 1. Show installed and latest fork versions in web and desktop while keeping upstream package versions unchanged.

## Background
OCH-097 compares commit ancestry. Oscar chose a separate human-readable version number per publication, starting at 1.

## Requirements
The approved main push workflow must publish the tested SHA and lightweight orcN-BASE tag atomically. Use remote numbering, reject non-fast-forwards, no-ops and failed checks. Keep counting across base releases. Change the existing shared About and update dialog directly because the same information applies to web and desktop. Share build identity and polling with the commit checker.

## Acceptance criteria
- [ ] First publication displays BASE-orc1. The next main push increments once regardless of commit count. A failed push consumes nothing.
- [ ] Local builds use the previous number plus -dev or BASE-dev before first publication. A missing number never hides a real commit update.
- [ ] Installed and latest versions are readable on update. No change to package versions, installation or deployment.

## Out of scope
Publishing, deploying and historical numbering.

## Comments

### 2026-12-24 08:59 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set complexity=medium; estimated_effort=1; status=ready.

### 2026-12-24 08:59 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-24 09:01 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Selected a single main push command with mandatory full suite, paired main and lightweight tag update, and no separate counter file. Remote orcN-BASE tags provide both the monotonic number and the base version at each tip. Direct pushes outside the command bypass numbering. The first publication, rejected retry, base upgrade and safety checks passed with simulated Git and test processes. No actual push.

### 2026-12-24 09:09 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Review found that temporary edits during testing could change what was tested and that a competing push could leave a tag-only operation. The publisher now uses a detached worktree, frozen install and post-suite checks of the local revision, remote main and numbering. Regression tests pass. The compiled checker reported 2.10.2-dev, then 2.10.2-orc1, then 2.11.0-orc2 available from simulated responses. Chromium verified About and the update dialog with orc1 and orc2 on the same base. The parser now preserves both fields. 3 publisher, 12 server and 23 UI tests passed; targeted lint passed. No live push, packaged Electron run or deployment. Awaiting acceptance.

### 2026-12-24 09:09 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.

### 2026-12-24 21:28 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Oscar explicitly requested a per-publication --skip-tests option after browser runs exhausted memory. Keep the suite mandatory by default, require an explicit waiver for that push and preserve all other publication checks. The old command rejects the flag before Git runs.

### 2026-12-24 21:28 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=in-progress.

### 2026-12-24 21:34 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Added a per-invocation --skip-tests option for explicit owner waivers. Four publisher tests passed, including default failure handling, invalid flags and intact Git guards. A local bare remote verified matching main and tag with the CLI override. Independent review found no issues. Earlier full-suite runs failed or stopped under memory pressure and did not publish. The three image viewer cases passed in separate processes, not the entire suite.

### 2026-12-24 21:34 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6020ab54ffewRZQPVqPDS1V2j)

Set status=review.
