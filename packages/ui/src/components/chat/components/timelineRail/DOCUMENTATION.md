# Timeline rail

Fork-owned (OCH-001). The rail on the chat's end edge: one span per prompt, reply text, thinking block, tool call and system record, laid out like a minimap of the transcript, with a frame over the part Chat shows. It shares upstream's `PromptNavigatorRail` mount point in `ChatViewport` (`chat/column/ChatViewport.tsx`; since v2.8.1 upstream's prompt navigator is a corner indicator with a list panel): `chatRailKind` (OCH-047, `chatRailKind.ts`) picks one of the two while `promptNavigatorEnabled` is on, so the toggle shortcut always drives the rail that shows. The upstream rail stays unmodified, so upstream changes to it can be compared and ported.

## Ownership

- `projectRailSpans.ts` turns the list's rows into spans: kind, lane, content size, stable ids, preview text.
- `layoutRailSpans.ts` owns the span-length formula, the placement of spans on the rail, and the pointer lookup.
- `layoutConversationMap.ts` picks the conversation map's boxes (OCH-044): every prompt and reply, thinned where they would overlap, with dots for the ones left out. `ConversationMap.tsx` paints them.
- `conversationMapVisibility.ts` owns when those boxes show (OCH-046) and the widths the map and the dimming blanket share.
- `TimelineRail.tsx` reads the list, subscribes to its position updates, paints spans and the frame, and handles hover, click, keyboard and load-earlier.

The rail owns no transcript data. Rows and their positions come from `MessageList` through `MessageListHandle.getTimelineLayout()`. `getTimelineLayout()` returns the timeline entries, the rows the list renders for them (a turn's head row carries the entry's key; its activity and reply rows follow) and LegendList's state; the rail's geometry for an entry runs from its first row to the row after its last. A prompt jumps through the timeline controller (`onSelectTurn`); every other span through `onSelectMessage` (`handleTimelineRailSelectMessage` in `chat/column/useColumnTurnNavigation.ts`), which unfolds the message's turn (`MessageListHandle.revealFoldedMessage`, plus `requestReasoningReveal` for a Thinking span), releases live follow and asks the list for the message (see the decision below). Reasoning spans follow the "Show reasoning traces" setting, as Chat does. The on/off setting (`promptNavigatorEnabled`), the toggle shortcut and `isPromptNavigatorPanelOpen` are the prompt rail's and are reused unchanged; Settings shows them with `chatRailKind` as one choice, Timeline, Prompt navigator or Off.

## Invariants

- Timeline is the default rail and can appear from the first prompt once the transcript and list are ready. The desktop prompt navigator needs 3 prompts. Mobile supports Timeline only and starts with the rail off. The enabled flag and rail choice stay on the device. Map visibility is a separate per-surface profile preference, initially `always`.
- Span length encodes content size on a logarithmic scale. `resolveSpanLength` maps zero to `minLength` and 10,000 characters to `maxLength`. Only counts above that cutoff qualify for overflow dots. A tool counts serialized input values plus completed output or error text and any error output. Its preview shows only selected fields, so preview length cannot determine span size.
- Prompts and direct responses sit on the start side, tools on the end side and other kinds in the center. Color distinguishes kinds that share a lane. A completed Question call with any nonblank answer gets one `:answer` marker for the call, as does an answered or declined page request. The marker keeps the message and part IDs but carries zero content characters.
- The scroll node supplies the materialized extent and both visible edges. `canLoadEarlier` exposes the boundary of loaded history.
- The frame maps each rendered row's start to its first painted span. The frame and pointer targets use the same painted tops, even when a collapsed header represents many calls.
- Both the top and bottom of each span advance in conversation order across all lanes when the track is taller than one minimum marker. `findRailSpanAt` depends on ordered tops. Very dense tracks can place consecutive edges within one device pixel.
- Every rail size is set in rem (`RAIL_SIZES_REM`) and resolved to px snapped to whole device pixels (`resolveRailMetrics`), so the rail follows the interface size setting like the rest of the UI and its thin gaps stay sharp. Only the offset that clears the overlay scrollbar is px, because the scrollbar is.
- Every span is at least `minLength` tall, and every point within `hitReach` of a span reaches exactly one span.
- No empty stretch on the rail is longer than `gapMax`.
- A span id is the part id, or the message id for records without parts. Tool spans prefix the part id with its message id because providers can repeat call ids across turns. The rail is keyed by session, so view state never crosses conversations. Its key is prefixed (`timeline-rail:<session key>`): `MessageList` is a sibling keyed by the bare session key, and two siblings sharing a key left the previous transcript mounted under the new one on every switch.
- Only the main rail responds to the app-wide keyboard toggle. Keyboard mode starts at the active turn or the end, arrows step by span, and Page Up or Page Down step by prompt. Pinned rails still handle pointer navigation.
- Scrolling only moves the frame: it writes the frame's transform and height and renders nothing. React never writes the frame's height.
- A wheel over the rail scrolls Chat, and a pointer never focuses the rail; only the toggle shortcut does, so keys stay with Chat.
- Spans use the chat label's `conversationColor` or `toolColor` at full opacity. Hover dims the other spans. System records and instructions have solid fills and no overflow dots.
- A `response` sits in the user lane but jumps to its owning message. It has no answer preview, prompt box or Page Up/Down stop. A completed tool alone is not evidence of a human response.
- The same-lane overlap pass shrinks a span by at most 30%, respecting both lane width and minimum length. Fitting the track's bottom can trim a span further, down to the minimum length.
- The rail runs the chat's full height. The transcript and composer reserve space at the end edge (`[data-timeline-rail]` in `typography.css`). On phones the gutter reserves the touch target and scrollbar together.
- A failed tool call keeps its tool color and gets a dot in `--status-error` beside its span on the end side, opaque at rest, so the kind of call that failed stays readable.
- Moving the highlight re-renders only the spans it moves between (`RailSpanMark` is memoized; the ring and the dimming are CSS on `aria-selected` and `data-dimmed`).
- Span content positions never go back, even when the list reports a stale row position.
- On desktop the conversation map shows while the pointer dwells anywhere on the rail track, including gaps between spans, or while keyboard navigation highlights a span. The card still follows individual spans. The map takes no pointer events, so hover, click and wheel stay with the rail and the map closes after the pointer leaves. It renders from the placed spans alone, memoized, so moving the highlight does not re-render it. Preview fills are translucent without blur or shadows.
- The `conversationMapVisibility` setting (OCH-046) decides the boxes: `always`, `whenRoom` (all of them, or none, when they do not fit beside the message column) or `off`. The hover card shows on every hover whatever the choice, and the dots go with the boxes. `always` needs no measurement, so the boxes show before the rail has measured the room.
- The blanket dimming the chat under the map paints at `--surface-background` at 50%, from the rail out to the farthest box, a prompt's. Past that edge it runs 4rem farther and fades to transparent there, so the boxes keep the full dimming and the blanket has no hard edge. It goes with the boxes: it is mounted only while they show and reach over the message column, and never for the hover card alone, which reads clearly enough by itself. It sits below the boxes (`z-10` against `z-20` and the card's `z-30`).
- `conversationMapVisibility.ts` owns the box widths (box, prompt offset) as both CSS and px. The map and the blanket read them from there, so the room check and what is painted cannot disagree.
- Map boxes never overlap: prompts are placed first, then each turn's last reply, then the other replies, earlier before later within each group, and a box that collides becomes a dot at its span's position. Prompt boxes sit 2.5rem farther from the rail than reply boxes, both edges, so the map alternates sides like a chat; prompt dots sit farther out than reply dots, as the prompt lane does on the rail.

## Decisions

### Why a short span can move down or grow

A short prompt after a long reply can start later but finish earlier. After same-lane sizing, a backward pass finds space for each span to move without crowding the next one. It reserves up to one device pixel between edges, using half the local pitch in dense runs and a fractional step for ties. A fixed pixel per marker would squeeze earlier replies when many tools share a short tail.

The forward pass moves a short span into that space and grows it only when moving alone cannot keep the ends in order. It retains up to a marker's minimum length of the original spacing so neighboring short tools stay selectable. Frame anchors and hit testing use the final positions.

### Why the mobile track captures one pointer

Mobile uses the same spans and jump targets as desktop. The marks are half as wide, so a finger can drift across lanes. A smaller lane penalty favors the nearest row while still breaking ties by lane. Only a press that starts on the track takes over scrolling. It jumps immediately, then jumps again when the captured pointer reaches another span. Release, cancellation or lost capture ends the gesture. The track keeps accessible labels and omits the hover card and map even with a keyboard or mouse.

### Why committed transcript changes and scroll geometry have separate signals

The list handle forwards total size changes and also publishes after committing its rows and entries because a collapsed tool can finish without changing row size. Both signals share a frame-aligned layout scheduler capped at one refresh per 250 ms during streaming. Scroll events update only the viewport frame and are coalesced separately, once per frame. `ChatViewport` mounts the track only once the transcript is shown, so the list and scroller are present when it subscribes. Detaching the track releases the listeners and pending work.

### Why the gutter shrinks around the message column

The full gutter makes thin spans easier to hit, but where it overlaps the message column it would intercept clicks on the end of a bubble. The gutter shrinks to the lanes there. The same measurement reads the room from the track's start edge for the conversation map. The scroller's content-box resize catches changes to column padding even when the outer container stays the same size.

### Why preview and jump feedback wait

The preview waits 220 ms before opening so a pointer crossing the rail does not flash a card, and allows 160 ms to cross out and back. Jump feedback waits for the virtualized target to mount and reach the viewport before starting the same 1200 ms tint as a message link. Each jump cancels the previous tint and bounded frame check.

### Why read the list's rows and not project the messages again

`ChatViewport` has the raw messages, but grouping them into rows (notices that open turns, hidden prompts merged into the previous turn, synthetic context folded away) is the turn projection's job. Reading `TimelineEntry[]` from the list means the rail shows the entries Chat shows; since upstream renders an entry as several rows (v2.8.1), the entry's key is its head row's key and the rail maps it to the run of rows that entry renders.

### Why the frame uses rendered rows and the marks use the whole turn

Packing marks into the height of a collapsed tool group would put many click targets on the same pixel. The rail spreads them across the turn by weight. Those weights are a poor estimate of scroll position: a tall table in the final reply can push its estimated start far down the turn.

The frame uses the transcript list's positions for message rows, folds, groups and part boundaries. A collapsed group's visible tail starts at its own message slice. Only spans sharing a rendered row need estimated offsets within it. Extra height goes to the text so a table cannot stretch preceding tool headers. A text continuation keeps the original span, and the frame stays inside the painted text until the next span starts. Rebuilding these anchors during layout leaves scroll updates with two binary searches and no transcript DOM scans.

An entry ends at the position of the following row when available, so estimated sizes count before their rows mount. The projection caches by entry identity and reasoning setting, so it can reuse unchanged rows during streamed updates without serving spans for a different visibility setting.

### Why one pointer target with a nearest-span lookup

Per-span hit elements padded to a minimum size overlap in a long session, where many spans share a few pixels. The whole gutter is one target, as in the prompt rail: the pointer's `y` goes to the nearest span within reach, later spans win ties because they paint on top, and the gap between two spans splits at the midpoint.

### Why the map dims the chat under it instead of the boxes carrying their own fill

The boxes are translucent by design (OCH-044), and over dense chat text the
messages below competed with the preview lines. A heavier fill per box would
have had to win over both theme surfaces and would still have left the gaps
between boxes reading as transcript. One blanket at `--surface-background` over
the whole stretch the boxes occupy is a single element, reads the same in every
theme, and dims what the boxes sit on. It is skipped when the boxes do not
reach over the message column, which is where it would change nothing anyway.
The hover card gets none: it is one opaque-enough card and reads by itself
(Oscar, 2026-10-27).

### Why "when there is room" is all the boxes or none

The room beside the message column is measured once per layout, so a partial
answer would need every box's own width decided in the layout pass. Narrowing
the boxes with the room also truncates the previews unevenly, which reads as a
bug rather than as a fit. Hiding the whole map keeps the one line the setting
has to be judged on: either the map is beside the messages, or it is not. The
room is measured from the track's own start edge, so the narrow gutter the rail
falls back to under a wide message column is already accounted for.

### Why long empty stretches are cut instead of drawn to scale

A pure minimap left large holes wherever the transcript is tall but holds few spans: a long answer is one span of at most `maxLength` over a row that maps to far more, and the list's tail spacer adds another hole at the end. The layout cuts every empty stretch down to `gapMax`, then grows the scale until the spans fill the rail again, taking the smallest scale that does so, so dense parts keep their minimap spacing. The short gap that remains is the only sign of a cut; a line marking each one was tried and dropped as noise. The frame maps through the same piecewise anchors, so it moves slower across a cut stretch.

### Why rem and not px

The interface size setting scales the root font size, and the rest of the UI is sized in rem. A rail in px kept its size while everything around it grew or shrank. CSS px already absorb the screen's pixel density, so the setting is what moved the proportions; device-pixel snapping keeps 1.5 px gaps from blurring on a 1x screen.

### Why the pointer lookup weighs the lane

Spans of different lanes often sit level with each other (a prompt beside the tool calls of the turn before it). With distance along the rail alone, the later span won the tie and pointing at a prompt picked the tool next to it. Each lane between the pointer and a span adds `lanePenalty`, so the span under the pointer wins and another lane is still reached when nothing nearer is.

### Why a non-prompt click asks the list, not the controller

The timeline controller places a message by `turnModel.messageToTurnIndex`, which maps replies through `parentID`. OpenCode v2 replies have no `parentID`, so the controller refuses every reply id, and `windowTurns.test.ts` pins that behaviour ("does not map assistant messages without a parent"). The rail's callback calls `onManualNavigation` (the controller's own follow release) and `MessageListHandle.scrollToMessageId`, whose index comes from the rendered rows and covers replies; the turn jump is the fallback. Jumping to the turn first and the message after did not work: the turn jump's settle loop pulls the viewport back to the turn for several frames.

### Why the header height is a constant

The list handle reports row positions relative to the end of the header. `ChatViewport` reserves a fixed `h-12` slot, so `LIST_HEADER_REM` adds 3rem to put the rows in the scroll node's coordinates.

### Why the rail forwards the wheel

The rail sits beside the scroller, not inside it, so a wheel over its full-height track scrolled nothing. The track re-dispatches the wheel event on the scroller first, so the timeline hook's wheel listener releases live follow as for a real wheel, then scrolls it by the event's delta.

### Why the map thins boxes out instead of spreading them

Prompts on a long rail sit closer together than one line of text. Pushing boxes apart with leader lines back to their spans was considered; it moves a box away from the part of the rail it describes. Leaving the colliding box out keeps every box at its span, and the dot it leaves says something was skipped there.
