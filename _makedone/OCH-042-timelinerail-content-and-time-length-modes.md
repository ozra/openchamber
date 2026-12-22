---
status: refine
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-001, OCH-023]
created: 2026-10-21 12:56
---
# TimelineRail content and time length modes

## Goal
Offer content-sized and duration-sized spans without changing navigation geometry.

## Background
The [rail](../packages/ui/src/components/chat/components/timelineRail/DOCUMENTATION.md)
currently sizes spans by content. Keep Content as the default. The
[sync protocol](../packages/ui/src/sync/DOCUMENTATION.md) marks only the end
of a turn, so Time needs timing evidence for each span.

## Requirements
- Add a two-state Content/Time control using the shared sprite Icon with
  content-size or clock imagery, translated state name, and tooltip.
- Persist the selected mode across conversations through the settings registry.
- Time mode sizes non-user spans by authoritative duration on a logarithmic
  scale with a 5-minute cutoff. Missing or invalid timing falls back to content.
- Never infer duration from neighboring records or busy events.
- Grow live timed spans at most once per second. Do no timer work while hidden
  or in Content mode.
- User-originated spans stay content-sized, anchored to the median of completed
  timed spans, or the midpoint when none exist. Recalculate the anchor only when
  the materialized history boundary changes.
- Switching modes changes painted length only. Positions and the frame remain stable.
- Parsed question answers remain content-sized when OCH-023, User-originated
  question answers, is available; it does not block the initial mode control.

## Proposed sizing rules

Count user-visible source characters, including visible tool input and output.
Exclude hidden fields, credentials and presentation labels. The current tool
count includes serialized input values, so verify that boundary separately.

```text
range = maxLength - minLength
contentRatio = log1p(min(contentChars, 10000)) / log1p(10000)
contentLength = minLength + contentRatio * range
timeRatio = log1p(min(durationMs / 1000, 300)) / log1p(300)
timedLength = minLength + timeRatio * range
userLength = clamp(base + (contentRatio - 0.5) * range, minLength, maxLength)
```

In Time mode use `timedLength` for a valid part start/end pair. Use message
creation and completion only for a span covering that entire message.
Missing, one-sided or reversed timestamps fall back to `contentLength`.
Only a live span with a known start can use elapsed time until it ends.
Tick just those spans while the rail is visible in Time mode.

Compute `base` once per history boundary as the median `timedLength` of
completed spans with valid timing, or the midpoint of the length bounds if
none qualify. Use `userLength` for prompts and parsed answers in Time mode.
Keep span IDs, hit targets, transcript positions and the viewport frame
stable. Animate only transform or opacity if a transition is needed.

## Acceptance criteria
- [ ] Both modes size spans correctly, including invalid timing and the cutoff.
- [ ] User spans retain content sizing and the documented normalization.
- [ ] Mode persists and switching leaves positions and frame geometry unchanged.
- [ ] Hidden and Content-mode rails perform no timing work.

## Out of scope
- Approximate tokens-per-second display, dropped from the original proposal.

## Comments
