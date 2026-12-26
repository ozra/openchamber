---
status: in-progress
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-052]
created: 2026-11-30 14:46
complexity: medium
estimated_effort: "2"
---
# Growing composer text hides behind the mobile on-screen keyboard

## Goal
On a phone, typing or dictating a multi-line prompt keeps the caret or insertion marker and
composer controls visible above the on-screen keyboard. The prompt scrolls with the conversation
and the controls stay docked above the keyboard.

## Background
Reported by oscar 2026-11-30: "as the prompt grows the text starts hiding behind the on-screen
keyboard". Upstream and the fork already carry keyboard machinery; the gap is likely in which
case it covers.

Code reading (`packages/ui/src/components/chat/composer/state/useMobileViewportPin.ts`):
- Effect 1 pins the form to the visual viewport only in **fullscreen composer** mode.
- Effect 2 pins the form to the keyboard top only on the **draft (new session) screen**, or on
  **Android** browsers for any session.
- Effect 3 lifts the form only for **iPad home-screen apps**.
- So an **iPhone (Safari or home-screen PWA) in an existing session** gets no pin at all; it
  relies on `interactive-widget=resizes-content`, which iOS WebKit ignores, plus Safari's one-off
  scroll-into-view on focus, which does not re-run as the editor grows. Prime suspect.
- Android Chrome falls under effect 2 (`createPinTracker`, ResizeObserver on the form), so if
  the report is from Android the cause is elsewhere (e.g. editor max-height vs.
  `--oc-kb-layout`, or the caret not scrolled inside the editor once it hits max height).

**Reporter's setup (2026-11-30):** Android, **Firefox**, installed as a home-screen app.
Happens on the new-session (draft) screen and in existing sessions; not using the fullscreen
composer. Seen while dictating (voice): the last line of text **and the composer controls**
(send etc.) go under the keyboard.

Revised suspect for that setup: Firefox's UA matches `/Android/`, so effect 2 *is* active. It
sets `top = max(0, visibleBottom - form.offsetHeight)`. If the composer grows taller than the
space above the keyboard, `top` clamps to 0 and the form's bottom (last line + controls) runs
under the keyboard. The editor's height cap (`useComposerHeightLimit`, `maxLines` and an optional
bound element) does not appear to be limited by the visual viewport above the keyboard. Also
to check: how Firefox Android reports `visualViewport` / honours `interactive-widget` in
home-screen mode, and whether dictation inserts bypass the pin tracker's wake-ups.

Still a hypothesis: not reproduced yet.

## Requirements
- Reproduce on the device/browser oscar uses, in an existing session and on the draft screen,
  with the keyboard mode setting at its default (`resize-content`) and at `native`.
- Fix the cause with the smallest change; prefer extending the existing pin/lift trackers over
  a new mechanism.
- Layout (oscar 2026-11-30, phones): **one scroll, not two.** The prompt text is the end
  of the conversation's scroll content. As the prompt grows, the conversation's end grows with
  it; scrolling scrolls the conversation and the prompt together. The prompt never scrolls
  internally on phones.
- The composer controls (agent/model info, mic, send) move out of the prompt box into a bar
  docked at the bottom, directly above the keyboard. They stay visible while you edit any line
  of a long prompt.
- While typing or dictating, the conversation scroll keeps the caret line visible above the
  docked bar. New agent output streaming in above the prompt must not move the caret out of view.
- Autocomplete popups (@ files, / commands) still anchor correctly in the new layout.
- No regressions for: fullscreen composer, draft screen, iPad home-screen app, Capacitor app,
  desktop, hardware-keyboard tablets, dictation (OCH-052 keeps the draft visible while dictating).
- Fork strategy (2026-11-30): **direct shared modification**, not an additive variant. The
  change is the phone composer's placement and the keyboard pins; a copied composer would
  duplicate the editor, draft, send and dictation logic. Shared stays everything; the core
  integration is a portal host in `ComposerSlot`, a dock element in the timeline footer, a
  docking hook, an uncapped editor mode, and three guards in the timeline scroll hook. Design:
  composer DOCUMENTATION.md, "One scroll on phones".
- Scope found while building: the mode covers the **phone layout in mobile browsers**,
  including installed web apps (Android Firefox/Chrome, iOS Safari as best effort). Not
  covered: the Capacitor app (its own keyboard choreography), and **tablets in a web
  browser**, which run the desktop composer. That composer has no open step before the
  keyboard appears, and moving a focused editor closes the keyboard. Tablets would need a
  separate mechanism and a decision from oscar.

## Acceptance criteria
- [ ] Reproduced on the reported device before the fix; repro steps recorded here.
- [ ] **Android Firefox home-screen app** (primary): typing *and dictating* 1 → 20+ lines, on
      the draft screen and in an existing session: last line, caret and composer controls never
      go under the keyboard.
- [ ] Same on Android Chrome; iPhone Safari is checked too, as a secondary target.
- [ ] Draft screen and fullscreen composer behave as before or better.
- [ ] Keyboard closes → composer returns to its normal docked position, no leftover inline styles.
- [ ] Focused validation per "Validation and user acceptance" in `AGENTS.md`; oscar accepts on his phone after the swap.

## Out of scope
- Native GPUI client (OCH-053..057).
- Changing the keyboard-mode setting.

## Comments

### 2026-11-30 14:55 · Claude Code (claude-opus-5-5)

oscar: Android Firefox home-screen app, draft + existing sessions, seen while dictating; last line and controls hidden. Prefers the box to grow, not to scroll internally. Background/requirements/AC updated.

### 2026-11-30 15:01 · Claude Code (claude-opus-5-5)

oscar: redesign for phones. The prompt is the end of the conversation scroll, so there is one scroll and the box never scrolls internally. Controls go in a bar docked above the keyboard. Voice = OpenChamber's mic; typing is the worse case.

### 2026-11-30 15:11 · Claude Code (claude-opus-5-5)

Set status=in-progress; complexity=medium; estimated_effort=2; depends_on=[].

### 2026-11-30 17:31 · Claude Code (claude-opus-5-5)

Implemented, uncommitted, not built. Design: composer DOCUMENTATION.md 'One scroll on phones'. In mobile browsers the opened phone composer moves into the transcript's footer (portal host, no remount), so it scrolls with the conversation. The editor has no height cap. The footer + model row is sticky at the bottom above the keyboard. On the draft screen the keyboard-pinned form is capped at the visible column and scrolls itself. Where only the visual viewport shrinks, the column gives up the covered strip. While docked: follow-to-end jumps instead of gliding and skips follow stops; editor mutations don't count as transcript growth; growth above a visible composer is compensated in the same frame. The @-list reveal now scrolls only the list.
Repro (isolated dev instance, Chromium, Android Firefox UA, 412x915, keyboard simulated at 430px visible, both layout-shrink and visual-viewport-only): before, at 20 lines, mic/send and the model row sat under the keyboard in a session, and on the draft screen the caret line did too. After: 1/10/30 lines in a session, both keyboard models, plus 1/30 lines on the draft: caret visible above the docked row, controls above the keyboard, editor never scrolls internally. Scroll-up shows the top of the prompt with the conversation above. Streaming reply: caret steady in every sample, at the end and with the caret on line 3 after scrolling up (0 displaced frames in a per-frame log). / and @ lists, send from draft and session, collapse with no leftovers, desktop unchanged (no dock, cap 168px). Unit: useMobileViewportPin.test 11 pass (2 new cases). Not run: a real Android Firefox/Chrome, iOS, Capacitor, dictation (needs a speech provider), dark theme visually. bun run verify could not start its stand here (network guard expects the bundled opencode-server). check:changed: type check passes. Ratchet/file-size/knip fail on the whole fork diff vs origin/main (merge work; knip ran out of heap); no new findings in the files this change touches. ChatInput.keystroke 'Enter right after last key' and 4 ChatInput.mentions cases fail with the docking hook switched off too (bootstrap TypeError in projection.ts), so they predate this change.

### 2026-11-30 17:49 · deploy supervisor

The one-scroll phone composer build was released. The desktop and mobile entry pages rendered in Chromium. Real-device Android Firefox testing remained open.

### 2026-11-30 18:06 · oscar

User test on the Android Firefox home-screen app, new-prompt/draft screen: keyboard typing now works as intended. Voice input still fails. During dictation on the draft screen, the composer and its buttons scroll under the keyboard. Reproduce with the dictation overlay open and the transcript growing. The request to reduce wasted vertical space in the phone composer is separate.

### 2026-11-30 18:14 · oscar

User report on the Android Firefox home-screen app: open an existing session with a short transcript, bring up the keyboard, and leave the composer empty. The composer floats about 200 CSS px above the keyboard, with side margins and inner bottom padding. The suspected cause is that the composer follows the short transcript in its footer. Oscar wants the composer flush against the keyboard at every transcript length and composer height, nearly full width and with compact bottom padding and model/agent controls. Verify zero keyboard gap and minimal side and bottom padding in a short session, long session and draft screen while typing and dictating. The exact insets and position of the model/agent controls still needed a decision.

### 2026-11-30 18:16 · oscar

Layout decisions from Oscar: use a small side inset of about 4–6 px, keep the rounded corners, and move model and agent into the existing row with attach, permission, mic and send. Keep the composer flush against the keyboard with no wasted bottom space.

### 2026-11-30 20:59 · OpenCode (GPT-6.2 Sol)

Follow-up reproduction on the isolated web app, Chromium with Android Firefox user agent, 412 px touch viewport, standalone display mode, simulated keyboard and fixture audio/transcript. Before the fix a short-session composer ended 182 CSS px above the keyboard edge at y=630. With 30 typed lines followed by 30 preview lines in a draft, Insert ended at y=1325. Dictation started from the draft pill also put Insert at y=892 with a simulated keyboard edge at y=430. The revised layout showed 0 px footer clearance and 5 px side insets. Direct-from-pill dictation reached 30 preview lines, kept its controls at y=430, inserted the transcript and collapsed without leftover styles. Physical Android Firefox testing is still open. Full matrix and independent review are in progress. No build or swap yet.

### 2026-11-30 21:05 · OpenCode (GPT-6.2 Sol)

Runtime follow-up passed in the isolated phone browser: short session, long session and draft × native (visual viewport shrinks) and resize-content (layout shrinks). At 30 typed lines and again at 30 dictated preview lines, the caret or insertion marker remained above the footer, the footer ended at the keyboard edge, and the editor/preview had no inner vertical scroll. All six cases inserted the transcript and returned to the pill with clean viewport styles. A hidden recap fixture previously added 120 px of scroll below the composer; clipping the collapsed spacer brought that to 0. Resizing the simulated keyboard during long-session dictation kept the marker and buttons visible. At 320 px RTL the controls still fit, the model sheet opened, and / and @ opened above the caret. Desktop and tablet browser checks kept the old composer geometry. UI type-check, targeted lint and 31 focused tests passed.

### 2026-11-30 21:15 · OpenCode (GPT-6.2 Sol)

Independent review found no correctness issues. The fullscreen browser composer also passed at y=0–430 with the compact dock disabled. The build contained the phone layout and in-flow dictation. Physical Android Firefox acceptance remained open. Chromium supplied the simulated keyboard geometry and a fixture supplied the speech preview.

### 2026-11-30 21:29 · oscar

Post-deploy phone feedback from Oscar: voice input seems to work well now. Follow-up requested for toolbar spacing and direct reasoning/agent selection; keep that separate from the keyboard docking and dictation fix.

### 2026-12-26 11:38 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar 2026-12-26 approved extending the compact phone layout to Android Capacitor, matching mobile web. Share the existing toolbar, portal and scroll logic. Native adjustResize alone owns keyboard height; remove duplicate padding, let draft form scroll inside the resized column. Preserve iOS native choreography, tablets, fullscreen and browser behavior. Verify focused cases and publish private 1.0.2-oscar (3) for device review, no live UI swap.

### 2026-12-26 11:46 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Published private APK code 3 (1.0.2-oscar). Android phone now shares browser compact controls and transcript docking; native adjustResize plus scrolling flex-bounded draft. No live web swap. 16 viewport tests passed incl. Android no double inset and native iOS exclusion; built CSS Chromium fixture short/long drafts at 100/125/175% within resized 360×420 viewport passed. Await physical keyboard, dictation and scrolling review. Earlier browser acceptance items remain separate.

### 2026-12-26 11:55 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Oscar: “Yes, prompt more compact now, seems good at first glance!” Positive initial Android phone feedback on the compact layout, not yet confirmation of long prompts, dictation or the update path.

### 2026-12-26 14:24 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Batch commit pending: isolated check:changed reached Skyfall’s 900s time limit at type-check with 2 GiB peak. Separate lint and ratchet/size checks passed; 56 focused tests passed across viewport, editor height, timeline and Android release validation. No source commit until the full gate passes.

### 2026-12-26 14:42 · Assistant (GPT-6.3 Astra, ses_d50931139ffeO70rQxAfmZ57S1)

Resolved the pre-commit blocker for this batch: isolated 5 GiB high / 6 GiB max, no swap, 4930 MiB Node heap. Full check:changed passed (6,988 files across 8 projects, parity, lint, Knip, ratchet, size). No persistent host changes.
