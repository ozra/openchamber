---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
complexity: small
estimated_effort: "1"
related: []
created: 2026-12-01 08:33
ended: 2026-12-04 08:27
---
# Measure and speed up switching between chat sessions

## Goal
Profile tap-to-correct-transcript on the current production build before changing it: warm back-and-forth and cold opens, short and long histories, phone and desktop, idle and streaming. Measure network and payload, history materialization, React/layout/paint, sidebar work and deferred selection separately. Ship the smallest measured improvements first. Evaluate a recent 1–2 viewport transcript with bounded lookahead and scroll-anchor preservation only if history is a measured cost; compare warm cached reveal with bounded refresh. Keep the desktop full-history rail available without blocking chat first paint; assess sparse stable marker IDs, order/position, type/color and hover snippets, with on-demand hydration at jumps. Preserve pins, navigation, explicitly loaded history, scope isolation and fresh streaming. Set latency and payload/heap guardrails from the baseline; provisional warm target around 100 ms.

## Background

## Requirements

- First implementation: shorten the reveal wait for a warm transcript only when it can keep its settled end position. Use the existing shared viewport rather than duplicating rendering or selection logic.
- Retain existing cold-open, saved-position and navigation behavior, live message delivery, and history and rail coverage. Leave cache and pruning policy to a later change if measurement warrants it.
- The shared viewport serves desktop web, Electron (including Mini Chat), and VS Code. Hosted mobile and Capacitor keep the existing reveal path where only one timeline is mounted.

## Acceptance criteria
- [x] Compare tap-to-readable median and p95 on the same isolated fixture against the unchanged live bundle, covering seven warm targets, layout shifts, foreign messages, and history requests. Report the scope of any speedup.
- [x] Verify older-history reading position and offscreen transcript freshness, including actual rendered replies rather than only completion badges. Check the phone-sized viewport where possible.
- [x] Stage the verified UI build. Swap and live acceptance need separate approval.

## Out of scope

## Comments

### 2026-12-01 08:33 · oscar

Code-reading baseline, no new timings: sync/DOCUMENTATION.md describes a paged tail and an initial cursor-extended ten-turn window, with smaller requests for mobile and explicit older-history loading there. The renderer already virtualizes rows; virtualization does not bound payload, message projection, or rail work. Selection starts the fetch before the sidebar commit and defers the transcript with a 300 ms starvation cap. Use profile:switch to measure actual time to correct content and profile:heap only if allocation or retention warrants it. Compare rail enabled/disabled on long desktop chats. Keep OCH-045 behavior in scope when considering eviction: history explicitly opened for inspection should stay available. Preserve rapid switches, saved positions, durable history, live updates, and off-tail jumps; show partial rail data honestly if summaries are still loading.

### 2026-12-01 08:49 · oscar

Profile-only pass on 2026-12-01, unchanged release bundle on an isolated fixture, headless desktop Chromium with accessibility tree active, seven sessions of 2–64 turns. Loopback: 35 warm switches, highlight 47 ms median, content exists at 258 ms, readable at 508 ms (p95 865 ms); 7 first visits readable at 609 ms median. Zero message-history requests on warm switches, including requests already in flight at click; median 2.6 KB decoded for ancillary requests. Longest seeded chat was faster warm than the shortest, so history length alone does not explain the lag. 4x CPU + 75 ms HTTP stress: 21 warm switches, median 2032 ms (p95 3046 ms), zero warm message-history reads; startup settle warning, stress evidence only, not a phone measurement. Attribution trace: list measurement, DOM reads, style/layout/paint and AX serialization are material; visible lag after rendered content is 250 ms median on loopback. Treat the reveal gate and large invalidations as candidates, not proven single causes; temporal network gate heuristic also names unrelated settings writes. Next proposal: isolate warm reveal/list and style work with AX on and off. Verify with a fixture stream that recent inactive sessions update through existing events while offscreen and require no blocking fetch on re-entry, except gap recovery; compare keeping bounded data vs mounted views before changing capacity. Preserve deep review, loaded pages and anchors; sparse rail summaries are an optional independent addition. Physical phone, live streaming freshness and memory cost were not measured.

### 2026-12-01 10:12 · oscar

Follow-up diagnostic, same release bundle and isolated headless Chromium with accessibility active: compared 3 vs 30 turns with identical prose fixture model, plus original 2 vs 64 mixed-content sessions. Warm median for 3 vs 30 was 235 vs 263 ms in original order and 257 vs 342 ms in reverse; original mixed pair stayed slower for 2 vs 64 (524 vs 337 ms, reversed 544 vs 249 ms). Contents and opening state matter; historical length alone does not predict warm cost. Browser-only CSS opacity override let pending transcripts paint without changing the existing settling code. 20 warm visits per batch: control 281 ms median / 545 ms p95, probe 163 / 322, reversed control 328 / 545. Content insertion stayed at about 150 ms in the same-order runs. No measured visible message shift during the 850 ms observation window on these fixtures; an outlier cold load and untested device/scroll cases rule out removing the gate globally. Proposed first prototype: early reveal only for warm, end-pinned, already usable viewports; preserve settle for cold and restored positions, then profile remaining commit/render cost and test seven-session offscreen streaming freshness, deep review, rail jumps and physical mobile. No application patch or retention change.

### 2026-12-01 11:07 · OpenChamber implementation agent (GPT-6.2 Sol)

Set status=ready.

### 2026-12-01 11:07 · OpenChamber implementation agent (GPT-6.2 Sol)

Set status=in-progress.

### 2026-12-01 11:22 · OpenChamber implementation agent (GPT-6.2 Sol)

Implemented a shared-viewport reveal shortcut for an idle retained desktop list. A revisit can paint when the existing gate releases if it has the same scope, unchanged transcript records and the same measured viewport at the end. Cold and non-retained opens, saved positions, navigation, active streams and content that can resize later still settle normally. The existing end pin runs through its usual settle frames. The shortcut holds no message payload alive and adds no fetches, pruning or retention changes.

Isolated 1600×1000 Chromium, accessibility active, same seven seeded targets (2–64 turns), unchanged release bundle versus that bundle with only the candidate reveal edit applied. Across 21 warm switches per batch, median tap-to-readable was 372 → 313 ms (16% faster); overall p95 was 507 → 517 ms. The shortcut ran on 14 comparable switches covering all seven targets: median/p95 304/545 → 274/420 ms; after the transcript entered the DOM its remaining wait shortened from 117/207 → 80/153 ms. Both batches had zero foreign messages, zero warm message-history reads and no measured movement of visible message anchors over 850 ms. Seven first opens had median/p95 494/1511 → 543/909 ms; startup and cold tails varied, with no claimed cold gain. The strict seven-chat round robin had zero shortcut hits, as it exceeds the four-view retention limit.

The isolated desktop smoke returned to actual rendered assistant text (2,039 characters in the visible slice) after the fixture turn finished offscreen, with no history read on re-entry and no early reveal for changed records. A long chat restored its reading offset within 2 px after leaving a position 1,772 px from the end. Seven new reveal regressions and 142 related existing tests passed. The separately parented review identified late sizing from inline pages, media placeholders and Mermaid; those paths retain settling. The review also caught strong retention of obsolete payloads and VS Code snapshot eligibility; the implementation uses weak keys and the docs describe the VS Code limitation.

### 2026-12-01 11:32 · OpenChamber implementation agent (GPT-6.2 Sol)

With the built candidate, seven desktop warm targets used zero history reads; the new offscreen assistant text rendered on re-entry, the rail loaded an older page, and the long chat restored its reading offset within 2 px. The desktop assertions passed; the headless driver hit a temporary-profile deletion race during teardown, after the assertions. UI type-check and focused lint passed.

For user acceptance, return to two or three idle recent chats, then leave a long chat while reading older history and confirm it returns to the same spot.

### 2026-12-01 11:32 · OpenChamber implementation agent (GPT-6.2 Sol)

Set status=review.

### 2026-12-01 11:58 · OpenChamber implementation agent (GPT-6.2 Sol)

The candidate mobile page booted in Chromium at 390×844 with touch emulation and one session switch completed. The repeated sessions-drawer driver could not reliably hit the next fixture row, so there is no seven-target mobile result or physical-device claim. The optimization requires retaining more than one scroller. Phones mount a single scroller and retain the normal reveal path.

### 2026-12-01 12:45 · oscar

After the live swap, Oscar reports switching feels about the same. No perceptible improvement confirmed. Scrolling feels very sluggish; no before/after comparison for scrolling, so regression is unconfirmed. Opening the menu was already sluggish before the swap. Keep switching acceptance open and track scroll/menu separately.

### 2026-12-04 08:27 · OpenCode (GPT-6.2 Sol)

Set status=done; moved to done/.
