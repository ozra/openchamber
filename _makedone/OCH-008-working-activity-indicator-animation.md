---
status: refine
created: 2026-09-01
kind: "feature"
aliases: ["PRD-008"]
---

# Working / activity indicator animation

## Goal

When the agent is working ("Foobar is thinking …"), there should be something
visibly moving that signals work is happening. Right now it can feel static, as
if nothing is happening.

## Requirements (rough)

- A moving/animated indicator whenever the agent is active (thinking,
  streaming, running tools).
- Subtle, not distracting; size/placement in the existing status row is fine.

## Note — functionality may already exist

There is already some busy/animation machinery in the repo that we should
review before building:

- `BusyDots` (`components/chat/message/parts/BusyDots.tsx`) — animated dots
  using `animate-busy-pulse` (`index.css:1726-1736`).
- `WorkingPlaceholder` / `StatusRow`
  (`components/chat/StatusRow.tsx`, `message/parts/WorkingPlaceholder.tsx`)
  render "… is working …" with `BusyDots` while streaming.
- `ReasoningTimelineBlock` shows a busy header while `isStreaming`.

So the "thinking …" state may already animate; the gap may be in generic/idle
or non-streaming busy states, or in how subtle the animation is. We'll evaluate
what already moves before adding anything.

## Acceptance criteria (when built)

- Any active working state has an obvious moving indicator.
- Idle/settled states are still.

## Comments

### 2026-12-01 13:17 · oscar

Oscar reproduced a missing activity indicator while a subagent runs in the background: sending several messages in the parent chat makes it look idle after the parent replies, even though its child is still working. Refine acceptance: keep a visible activity indicator in the parent while it or a descendant has confirmed running work, including while composing/sending another message and after the parent turn ends. Show the indicator in the child when viewing it; distinguish background activity from a foreground response so controls such as Stop do not imply the wrong target. Base this on authoritative live activity, not persisted history; clear when all work ends, errors or is cancelled. Use subtle motion and a static cue for reduced motion. Verify nested work, switching away/back, reconnect and multiple children. No implementation authorized by this report.

### 2026-12-01 13:19 · oscar

Same-session follow-up: a background shell line eventually appeared at the bottom while the subagent was still working. Oscar wonders whether it took a long time to move there. Cause unconfirmed: distinguish the shell only starting or being announced late, the row remaining above the viewport until scroll/follow, and delayed visibility of an activity indicator. Reproduce in a parent chat that receives new messages with a child active. The parent activity cue should be visible before any shell row exists and should not rely on the reader scrolling to that row; preserve the reading position.

### 2026-12-01 13:20 · oscar

The late cue appeared in the docked composer status row with a shell icon, command preview, subagent label, elapsed time, and Stop. Reuse this placement where appropriate. Investigate when the child becomes visible to the parent versus when a descendant shell gets its own row. The visible shell state does not establish the cause or duration of the earlier gap.

### 2026-12-01 13:20 · oscar

Oscar confirms the descendant shell had already been running for well over a minute before the docked composer status appeared. Diagnose the delay between child shell start, delivery of the live job/session event, and rendering the composer status. Check whether sending a parent message or another later event caused the row to appear. The reported minute-plus lag is user-observed; exact onset and trigger are still unmeasured.

### 2026-12-01 13:22 · oscar

Refined hypothesis from Oscar: a descendant shell has a composer status row, but a running subagent may have no equivalent cue when it is thinking or using non-shell tools. Reproduce in two separate phases: a child running without a shell, then a background shell started inside that child. Time child and shell starts against their first visible cues independently. Earlier report put shell visibility more than a minute after shell start; exact timing is unverified, so keep both missing child-only coverage and possible late shell visibility open.

### 2026-12-01 13:24 · oscar

Product decision from Oscar: the primary cue answers one question, whether the session is at rest. Show one persistent, glanceable busy cue whenever confirmed foreground or background work is running in this session or its descendants, including subagents without shell jobs and an idle parent with an active child. Reuse an existing status location where possible. Tool names, timers and stop controls are optional detail and must not be required for the cue. Clear only when the last confirmed activity ends; handle reconnect without displaying old persisted busy state as live.
