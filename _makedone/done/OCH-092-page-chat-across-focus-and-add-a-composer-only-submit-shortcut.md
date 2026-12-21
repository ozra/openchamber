---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-21 12:36
complexity: small
estimated_effort: 0.5 dev-days
ended: 2026-12-21 13:05
---
# Page chat across focus and add a composer-only submit shortcut

## Goal
Web and Electron: plain PageUp/Down page active history from ordinary focus including composer, leaving editors and special views alone. Alt+S defaults to normal submit only in focused prompt, configurable via existing shortcut overrides. Cancel delivered browser defaults. Preserve existing chords. Validate both directions and focus boundaries. Direct shared key handling; no newline or queue policy changes.

## Background
Plain paging was wired only to the web prompt. The shared timeline already supports paging. The previous proposal for multiple newline and submit bindings is broader than this request.

## Requirements
Use the shared column for paging and existing shortcut settings for one additional submit command. Keep the composer responsible for its own modes. No new persistence format.

## Acceptance criteria
- [ ] Plain page keys move the visible transcript from the prompt, ordinary buttons and page background in web and Electron. Editors, terminals and overlays keep their keys.
- [ ] Alt+S submits once only from a focused composer, respects normal queue behavior, and cancels the delivered key. Rebinding or clearing it leaves Ctrl+Enter intact.

## Out of scope
Newline bindings, empty submit policy and shortcuts intercepted before reaching the page.

## Comments

### 2026-12-21 12:37 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=ready; complexity=small; estimated_effort=0.5 dev-days; depends_on=[].

### 2026-12-21 12:46 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=review.

### 2026-12-21 12:46 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Shared column routes bare page keys through the existing viewport controller from ordinary controls and the background. Composer keeps its pre-CodeMirror route in both runtimes. Submit prompt is a single configurable chord using normal submit policy. Review found a saved Alt+S sequence could silently start sending drafts. Reproduced the collision in schema tests and made the new default yield to saved bindings. Focused composer, controller, shortcut, locale and focus tests and scoped lint passed. Chromium and Electron exercised on isolated synthetic history with CDP keyboard input and prompt requests intercepted locally. No deployment. Pending user acceptance on physical keyboards, especially browser menu behavior.

### 2026-12-21 12:58 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar requested deploy and swap. Already live via the shared checkout UI-only swap och-deploy-OCH-079-20261221-135024-b0344f7ce6327917. Supervisor kept it at 12:57:31 UTC, PID 499903 unchanged, both local checks passed. Verified active entry and both shortcut code and label chunks byte-for-byte locally and through the public host, including desktop paging and saved-chord collision guard. No redundant exchange. Awaiting user testing.

### 2026-12-21 13:01 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=in-progress.

### 2026-12-21 13:04 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar retested on Firefox/Linux after refocusing the composer and paging now works consistently. Laptop requires Fn+arrows, possibly omitted during the reported failure. Chromium also passed repeated click refocus. Stopped the Firefox investigation without further code changes. Alt+S user acceptance still outstanding.

### 2026-12-21 13:04 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=review.

### 2026-12-21 13:05 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar explicitly accepted the deployed keyboard changes and requested closure. No additional checks requested.

### 2026-12-21 13:05 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
