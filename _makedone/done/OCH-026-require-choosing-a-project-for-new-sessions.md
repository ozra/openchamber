---
status: done
created: 2026-09-03
depends_on: []
complexity: small
estimated_effort: 1-2 dev-days
related: ["OCH-013"]
kind: "feature"
aliases: ["PRD-026"]
ended: 2026-12-20 09:47
---

# Require choosing a project for new sessions

> From the PRD inbox (draft 2): "REQUIRE choosing project on new session —
> don't use 'chat' by default".

## Goal

With the setting enabled, starting a new session from a global entry point must not silently default to
the "chat" target. The draft opens with the project picker open and focused,
with the last used project highlighted. Sending stays blocked until confirmation.
The picker behaves exactly like every OpenChamber picker (PRD-013): arrow keys
move, Enter confirms.

## Background (original draft, entry points need rechecking)

- `openNewSessionDraft()` with no options resolves `target = "chat"`
  (`sync/session-ui-store.ts:1109-1116`) whenever no explicit project or
  directory is given. The global entry points — sidebar header button
  (`SidebarNav`), session switcher dropdown item, command palette, and the
  keyboard shortcut — all call it bare, so every one of them opens a chat
  draft.
- Projects already have explicit per-project creation paths (project heading
  `+`, group `+`, folder `+`, project menus), and those pass an explicit
  project so they are not affected by this change.
- A draft target selector already exists in the desktop composer
  (`showDraftTargetSelectors`, `ChatInput.tsx:2587`) shown while a draft is
  open and not in VS Code. Work needed is about *initial state, focus, and
  send gating* of that selector, not building a new picker.

## Requirements

- Extend the shared picker and global draft action directly. The setting
  defaults off. Reuse project data, target selection and explicit launch paths.
- Add a persistent on/off setting in Settings > Sessions. Store it separately
  for mobile and desktop using the per-surface profile setting. Each defaults
  off and preserves the current flow. The following requirements apply when on.
- Every global New session action immediately opens the existing project
  picker as a full-height popup. Use the available viewport height and scroll
  long lists inside it. Show existing projects without another click.
- Highlight the last used project and scroll it into view on open. Keep the
  list order. If that project is unavailable or there is no history, highlight
  the first available project. A highlight alone does not confirm the target.
- The project picker is **open and focused** so it is immediately obvious what
  the user must do: arrow up/down moves through choices, Enter confirms
  (PRD-013 invoke-consistency).
- Follow "Show chats in the sidebar" (`sidebarShowChatsSection`) on the
  current surface. When off, omit the built-in Chat option and require a
  project. When on, allow Chat as an explicit choice. Never default to Chat.
- Block sending until the user picks an available target.
- Per-project entry points keep their explicit target and shortcut the picker.

## Acceptance criteria

- Turn the setting on, reload, and start 2 successive sessions. Each time the
  full-height list opens immediately, including after a previous project choice.
  One click on a project closes the popup and focuses the composer there.
- Turn it off and reload. New session follows the original flow.
- Enable the picker on mobile only. Reload both surfaces and verify desktop
  still opens directly. Reverse the settings and verify the opposite.
- Use a project near the end of a list longer than the screen. Open New
  session and verify its row is visible and highlighted without scrolling.
  Enter confirms it immediately. Dismissing the picker confirms nothing.
- With the setting on, New session from any global entry point opens with the project picker
  focused, no chat default, and sending disabled until a choice.
- Arrow keys navigate, Enter confirms; behavior identical regardless of where
  the draft was opened from.
- With sidebar chats hidden, dismissing the picker leaves sending blocked.
  Selecting a project such as `chattish` sends to that project.
- With sidebar chats shown, Chat is selectable alongside the same projects.
- Per-project `+` actions open directly in that project without the picker.

## Out of scope / future

- Redesigning the picker itself (PRD-013 owns picker behavior).
- VS Code compact layout, which already forces a project target.

## Comments

### 2026-12-19 00:42 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d745cb894ffeRLdOPp06tv7APB)

Set status=ready.

### 2026-12-19 00:42 · Assistant (GPT-6.3 Astra, ses_d745cb894ffeRLdOPp06tv7APB)

Set status=ready.

### 2026-12-19 00:42 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d745cb894ffeRLdOPp06tv7APB)

Set status=in-progress.

### 2026-12-19 10:20 · Assistant (GPT-6.3 Astra, ses_d7235d678ffefvTs071jSnKBrt)

The swap wrapper exited 0. At 10:19:53 UTC the supervisor kept the swap based on operator acceptance and passing local checks. It exited 0 without recovery or rollback. All checks passed throughout the 7-minute window. At the deadline, local OpenChamber :3096 returned HTTP 200 in 5 ms, direct shared OpenCode passed in 82 ms, and public OpenChamber returned HTTP 200 in 104 ms. The public check was report-only.

The observations log does not verify the live index SHA256 against 6c16a3c6b1e0352ce1da029bd51d9e167a1a1393a5ad3b02979d100bcbbe7378, UI rendering, or the presence of pickProjectOnNewSession. Confirm those separately and check that the independent mobile and desktop toggles default to off.

### 2026-12-20 09:47 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Oscar accepted all live changes and requested a local commit including tickets. Confirmed both picker setting keys in live SettingsView assets.

### 2026-12-20 09:47 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=done; moved to done/.
