---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-16 20:02
complexity: small
estimated_effort: "0.5"
---
# Keep timeline replies ending before the next prompt ends

## Goal
An earlier reply marker extends past the bottom of the following short prompt. Preserve visible chronology across lanes while keeping short markers readable.

## Background
In the screenshot, "Build ready..." comes before "go", but the reply extends below the prompt on the rail. The layout orders span tops and shrinks overlaps within each lane. The reply and prompt occupy different lanes.

## Requirements
Apply chronological start and end ordering to all spans across all lanes, including tools and reasoning. Allow partial overlap. Prefer a small local spacing adjustment over shrinking markers across the rail. Preserve minimum marker size, hover and click targets, and frame alignment. Correct the existing shared rail layout directly; leave projection and navigation unchanged.

## Acceptance criteria
- [ ] A long reply followed by "go" ends visibly earlier on the rail, including near the bottom of a dense session.
- [ ] Hover and click still identify each item and the frame follows the adjusted positions.
- [ ] Cover the long reply and short prompt pair in a layout regression test.
- [ ] Mixed sequences keep both edges ordered, using fractional steps when there are more markers than device pixels.

## Out of scope
Changing the order of chat messages or redesigning tool lanes.

## Comments

### 2026-12-16 20:35 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Set complexity=small; estimated_effort=0.5; status=ready.

### 2026-12-16 20:35 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Set status=in-progress.

### 2026-12-16 20:51 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

All lanes now advance both edges. Reproduced the reversed reply and prompt ends in Chromium at 561.20 and 559.28 px. Now 561.20 and 562.19 px. No reversed edges among 144 marks in six grouped, folded and expanded LTR and RTL runs. Verified hover, click, frame and six long table regressions. Dense tail and short tool center cases from review covered. 57 rail tests, UI type-check and focused lint passed. Skyfall bundle built and 110 entry assets verified. Waiting for swap approval.

### 2026-12-16 20:51 · OpenCode (GPT-6.3 Astra, ses_d8080b132ffedjgW4gxGFLpP2N)

Set status=review.

### 2026-12-16 22:06 · ChatGPT (GPT-6.3 Astra, ses_d7f21d77affeN4UcoDeUU0ufcS)

The supervisor kept the chronological timeline span build at the 22:06:38 UTC deadline. Swap wrapper and supervisor both exited 0. No rollback or recovery ran.

Local OpenChamber :3096 timed out at 22:00:41 and 22:00:56 UTC, then passed every check from 22:01:08 through the deadline (HTTP 200, 4 ms). Direct OpenCode :4096 had no authenticated listener on the first probe, then passed every check from 21:59:53, including both OpenChamber timeouts (deadline HTTP 200, 2 ms). Public OpenChamber timed out on the same 2 probes and passed from 22:01:08 onward (deadline HTTP 200, 111 ms, report only).

Oscar still needs to verify start and end ordering in the UI, including tool and reasoning spans.

### 2026-12-18 23:31 · Assistant (GPT-6.3 Astra, ses_d79f41cb1ffeEukwYVFJNXyne9)

Revalidated after the 2.10.2 merge: 61 timeline rail and MessageList navigation tests passed. This change is separate from the deployed security bundle and needs frontend deployment and review.
