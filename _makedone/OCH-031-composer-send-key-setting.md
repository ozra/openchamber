---
status: "in-progress"
created: 2026-09-05
depends_on: []
complexity: small
estimated_effort: 0.5-1 dev-day
related: ["OCH-013","OCH-024"]
kind: "feature"
aliases: ["PRD-031"]
---

# Composer send key setting

## Goal

Let the user pick between the composer's original send behavior and one where
Enter always writes a newline and Ctrl/Cmd+Enter submits. This splits
requirement 1 of PRD-013 — Keyboard navigation and focus into its own
deliverable.

Two options, not a general keybinding surface. Making the send key a rebindable
entry in the shortcuts registry was considered and rejected: see "Why not the
shortcuts registry".

## Background

The [composer Enter preference](../packages/ui/src/components/chat/composer/DOCUMENTATION.md#enter-preference)
replaces the original desktop rule that Enter sends. Keep both submission
actions reachable from the keyboard so users can queue or steer a follow-up
and still force an immediate send.

## Requirements

### The setting

Upstream shipped this capability independently while the fork's first cut was in
flight, as the composer toggle **Enter sends** (`enterToSend` plus
`enterToSendConfigured`), with settings UI, settings search and i18n in every
locale. The fork uses **that** setting rather than a parallel one — see
"Relationship to upstream" below. The two positions read:

**Enter sends *on* — "Enter sends (original)"**

Original desktop behavior. Enter submits, Ctrl/Cmd+Enter submits now, Shift+Enter
is a newline. No new chords.

**Enter sends *off*** (**the fork default**)

| Key | Action |
|---|---|
| Enter | newline in the desktop composer |
| Shift+Enter | newline |
| Ctrl/Cmd+Enter | submit, honoring `followUpBehavior` |
| Ctrl/Cmd+Shift+Enter | submit **now**, bypassing queue/steer |

Ctrl/Cmd+Enter takes over the role plain Enter had, including its queue/steer
behavior, and the send-now escalation moves up to Ctrl/Cmd+Shift+Enter so it is
not lost.

## Relationship to upstream

Upstream's `enterToSend` covers the same ground with a different taste in two
places, and the fork overrides exactly those two:

| | upstream, Enter sends off | this fork |
|---|---|---|
| Shift+Enter | **submits** | newline, always |
| Ctrl/Cmd+Enter | submits now, bypassing queue/steer | submits, honoring queue/steer |
| Ctrl/Cmd+Shift+Enter | submits now | submits now |
| default | unconfigured — the old per-surface heuristic | Enter sends off |

Spending Shift+Enter on "submit" costs the one chord every text editor uses for
a line break, and leaving Ctrl/Cmd+Enter as the only send makes the queue
unreachable from the keyboard when `followUpBehavior` is `queue` (its default).

The fork reuses upstream's registry entries, server validation, settings
toggle, search and translations. This replaced the parallel `composerSendKey` setting and its
`submit/sendKey.ts` resolver. The current implementation splits the work:

1. `composer/keyboardPolicy.ts` — one expression: Shift+Enter never submits.
2. `composer/input/createComposerKeyHandler.ts` computes `sendNow`. With Enter-sends off, the
   send-now escalation is Ctrl/Cmd+**Shift**+Enter, so plain Ctrl/Cmd+Enter
   falls through to the queue/steer branch.
3. `stores/ui/initialState.ts` sets `enterToSendConfigured: true`.

Upstream's `keyboardPolicy.test.ts` asserts the behavior the fork overrides; its
`configured disabled Shift+Enter` case is inverted here and marked. If a future
catch-up drops these, the symptom is Shift+Enter sending mid-sentence.

### Invariants in both options

- Shift+Enter on its own is always a newline and never submits.
- Both submit actions — "submit per `followUpBehavior`" and "submit now" — stay
  reachable from the keyboard.
- Nothing about queueing or steering changes. This PRD decides *which key*
  submits, not *what* submitting does.
- Mobile has its own "Return key sends" preference.

### Persistence

Verify that the existing setting survives a restart. Follow "Adding persisted
settings" in `AGENTS.md` for the registry and server validation rules.

`enterToSend` and `enterToSendConfigured` are profile preferences. Mobile
uses the separate `mobileReturnKeySends` preference.

## Why not the shortcuts registry

`packages/ui/src/lib/shortcuts/` supports customizable bindings, and
`compose_send` would fit there. It was rejected for this PRD:

- `shortcuts/DOCUMENTATION.md:13` and `:50` exclude text-editing keys from
  `SHORTCUT_SCHEMA` by design. A newline binding is text editing.
- The dispatcher listens on the window. A bare `enter` binding as an application
  command would route every Enter in the app through the registry and rely on
  handlers returning `false` to get out of the way.
- The override contract is `Record<string, string>` and cannot express a
  per-surface (desktop vs mobile) binding without a migration.

Revisit if the requirement grows beyond these two presets.

## Component strategy

Follow "Customization strategy" in `AGENTS.md`. Reuse upstream's setting
and limit the overrides to the shared default and key handling so routine
merges keep one persistence path.

## Implementation anchors

The three fork edits listed under "Relationship to upstream". No new store
field, no new registry entry, no new i18n key:
the setting already exists upstream and already round-trips.

Note that upstream's hint text for the toggle still says the setting controls
Enter *and Shift+Enter*. Under the fork it controls Enter only. The string is
left alone on purpose — rewording it in thirteen locale files would reintroduce
the merge surface this design just removed.

## Acceptance criteria

- Enter sends **on**: Enter submits on desktop, Ctrl/Cmd+Enter submits now,
  Shift+Enter writes a newline.
- Enter sends **off** (the default): Enter writes a newline on desktop;
  Ctrl/Cmd+Enter submits and honors queue/steer; Ctrl/Cmd+Shift+Enter submits
  now.
- Shift+Enter alone writes a newline in both positions.
- The setting survives a restart (client autosave and server `settings.json`)
  and is reachable from settings search.
- Intentional behavior for web, desktop, VS Code, hosted mobile, and Capacitor
  mobile — the policy lives in the shared composer, so all runtimes agree.

## Validation

- `bun test src/components/chat/composer/keyboardPolicy.test.ts` (the key matrix)
- `bun test src/lib/persistence.test.ts` (round trip)
- `bun test src/lib/settings/registry.test.ts` (registry and snapshots)
- Manual: both positions on desktop, in focus mode, and on mobile,
  against a busy session so queue/steer is exercised.

## Known limitation (pre-existing)

iOS and Chrome Android defer Enter through a synthetic re-dispatch that drops
modifiers; `ComposerEditor` restores only the shift state
(`ComposerEditor.tsx:225-235`). A hardware Ctrl/Cmd+Enter on those platforms can
therefore arrive as a plain Enter. This already affects today's mobile behavior
and is not introduced here.

## Out of scope / future

- Making the send key a rebindable entry in the shortcuts registry.
- Changing queue/steer semantics or the `followUpBehavior` setting.
- A separate send key for other Enter-submitting inputs (question card, inline
  comments, dialogs).
- The remaining PRD-013 requirements.

## Comments

### 2026-12-04 08:27 · OpenCode (GPT-6.2 Sol)

Oscar verified on the live app that Enter and Shift+Enter add newlines and Ctrl+Enter submits as desired. Current code matches that key mapping, but with Enter-to-send off, Ctrl+Enter still follows the queue/steer preference in a busy chat; Ctrl+Shift+Enter is the explicit send-now shortcut. Closure was conditional on the code matching, so leaving the status unchanged until the intended busy-chat behavior is clear.
