# OpenChamber Agent Guide

## Purpose

OpenChamber provides shared web, desktop, VS Code, hosted-mobile, and native-mobile UI surfaces for OpenCode.

This file contains only always-on repository rules and routing. Detailed workflows belong to project skills and module documentation.

## Working in this repository

This repository is Oscar's OpenChamber fork. These rules always apply, including
when the user does not mention the fork. They take precedence over conflicting
project skills. Record local exceptions here and keep upstream skills unchanged.

### Tickets

Before adding or refining a ticket, implementing a customization or editing
`_makedone/` or `custom-dev/`, read `_makedone/MAKEDONE.md`. Follow its rules
for loading related tickets, attribution and status changes. Ideas start in
`refine` with `mdo new`. Implementation starts only after `ready`.

Use OCH for product changes. Track installation configuration, upgrades,
deployments and troubleshooting with the operator. File any software defect
found during that work separately in OCH. Keep proposals, acceptance criteria
and status in tickets. Document shipped contracts and design reasons in the
owning module's `DOCUMENTATION.md`. Link to the owner rather than maintaining
a second summary.

### Customization strategy

When a UI change alters a component's purpose, interactions, layout role or
visual identity, prefer a fork-owned variant beside the upstream component.
Copy presentation code when useful. Keep both versions independently reachable
for comparison and check upstream fixes for both after merges.

Share authoritative data, transport, state, security checks and domain logic.
Keep one owner for fetching and polling. Limit core changes to registration,
routing, shared contracts, layout integration and narrowly extracted helpers.
Edit the shared component directly for behavior everyone should get, shared
correctness fixes, or when a variant would duplicate authority or require
broad layout changes. Small settings, shortcuts and formatting usually fit here.
Before implementing substantial UI work, record the choice and reason in the
ticket, what stays shared and the smallest required core change.

### Localization

For fork copy, edit English only in `packages/ui/src/lib/i18n/messages/`.
Use `en.settings.ts` for `settings.*` and `en.ts` for other keys. Other locales
inherit English through dictionary spread and `formatMessage` fallback
(OCH-039). Leave translations alone except to remove stale keys on rename or
deletion so `messages.test.ts` keeps passing. No translation placeholders.
Upstream contributions still follow `locale-ui-patterns` for every locale.

### Adding persisted settings

Follow "Adding a setting" in `packages/ui/src/lib/settings/DOCUMENTATION.md`.
`SETTINGS_REGISTRY` owns persistence. Use the store's initial state for defaults
and its setter for side effects. For sidebar preferences that vary by surface,
use `scope: 'profile'` with `perSurface: true`. Regenerate both snapshots with
`bun run settings-registry:generate`. Add server validation and a drift-test
sample only when the registry gate is insufficient. Include the Settings
control and search entry per `settings-ui-patterns`.

### Validation and user acceptance

For mobile or web changes, minimize time to screen. Run only the smallest
check that exercises the change and build only what the user needs to try it.
Show the result as soon as that check passes. Defer broad checks until the
relevant commit or push gate unless the user asks for them sooner. Keep
deployment and restart approvals in place.

For other changes, start with focused checks and run broader checks when
required by the affected contracts, tooling or generated assets. For runnable changes:

1. Verify the behavior, then give the user concrete steps to try it.
2. Oscar's acceptance is standing authorization to commit that outcome locally.
   Run required checks and commit promptly without asking again. Keep one
   focused commit per accepted outcome, including its tests, docs and ticket.
   Isolate shared-file hunks; never sweep in other work or disturb another
   session's staging. If blocked, record and report what remains uncommitted.
3. Offer optional checks separately; they do not delay the commit. Mark `done`
   only after explicit acceptance and any selected checks pass. Neither
   acceptance nor a local commit authorizes a push, release or deployment.

### Before every push

By default, run the full test suite from the repository root with `bun run test` on the
exact revision to push. Hold the push until the entire suite and all required
checks pass. Failed, interrupted or incomplete runs block the push, including
unrelated failures. If the revision changes, rerun the suite. A green run
does not authorize a push.

For an explicitly authorized push to `ozra/openchamber` main, use
`bun run fork:push` from a clean main checkout. It runs the full suite itself,
then publishes the commit and its numbered tag atomically. A plain
push bypasses numbering. Never move or delete published `orc` tags.

Only when Oscar explicitly authorizes pushing without the full suite for
this publication, use `bun run fork:push --skip-tests`. This waives only
the full-suite requirement for that push. Keep the pre-commit checks and
report any failed or incomplete runs. A request to push alone is not a waiver.

### Shared behavior

- Label turn timing and token rates as approximate. The protocol marks only
  the end of a turn. See `packages/ui/src/sync/DOCUMENTATION.md`.
- Icons, shortcuts and palette commands open the same picker. Improve the
  picker itself for every entry point (OCH-013).
- When planning stackable views, cross-view decorations or Question answer
  projection, consult OCH-019, OCH-022 or OCH-023 respectively. These are
  proposals. Check the owning module for what ships today.

### Deploying the fork

Follow the deployment runbook for the installation. Prepare and validate the bundle before
requesting a restart. If the restart would interrupt the current agent, hand the swap to the
installation's detached deployment supervisor after approval.

## Instruction Order

These steps are mandatory. Before editing, you **MUST**:

1. Follow this root guide.
2. Load every project skill whose `description` matches the change, and every
   reference those skills require. Any source change starts with
   `openchamber-change-discipline`.
3. Read the nearest `DOCUMENTATION.md` (under `packages/**`) for each module you
   change, and the package `README.md` for package-level work.
4. Follow local code and test precedent.

If these sources materially conflict, stop and resolve the conflict instead of silently choosing one.
Do not start editing before every matching skill and required reference is read.

## Working a Change

Every fix and feature goes through these steps, in order. What counts as proof, and where to run each kind of change, is in `openchamber-change-discipline` (*Proof*, *Where to run it*).

1. **Reproduce.** Make the failure happen the way a user hits it, in the runtime that runs the code; for a feature, see what that runtime does today where the feature goes. Unreproduced goes to the report with what you tried before any fix.
2. **Fix the cause.** The smallest change that removes it. A correctness problem you trip over is fixed in the same change when the fix is small, wherever it sits; one that would visibly grow the change or needs a maintainer decision goes to the report or its own pull request.
3. **Prove it.** Run the same reproduction and watch it pass. A case you noticed and did not run is unfinished work, never a line in the report. The reply says the proof in a clause, as `communication-style` (*Replies in a session*) describes.
4. **Second look.** The `review-changes` agent on the diff (`.opencode/agent/review-changes.md`), or a reviewer on another model where your tool has no such agent; one-line and text-only edits go without. Answer findings per `openchamber-change-discipline` (*Answering Review Findings*).
5. **Hand off.** The working tree for the person you work with, or a pull request (*Pull Request Handoff*).

## Runtime Boundaries

- `packages/ui`: shared React UI, state, sync, and runtime contracts.
- `packages/web`: web surfaces, OpenChamber server, managed/external OpenCode lifecycle, and CLI.
- `packages/electron`: native desktop shell and privileged Electron boundary.
- `packages/vscode`: extension host, webview, and runtime bridge.
- `packages/mobile`: Capacitor iOS/Android shell; bundles the mobile web surface and connects to an existing OpenChamber server.
- `packages/docs`: product documentation; not a Bun workspace.
- `packages/sdk`: guest contract for third-party panels. Manifest parse, iframe envelope, `connectHost`. Host and guest import from here; do not copy these types into `packages/ui`.
- `packages/extensions`: app-owned SDK extensions and their build registry, not a Bun workspace. See its `DOCUMENTATION.md` for trust, packaging, and migration rules.

Shared UI data access and OpenCode calls: `ui-api-decoupling`.

Shared contracts must define intentional behavior for every applicable runtime: web, desktop, VS Code, hosted mobile, and Capacitor mobile.

## Always-On Constraints

- Do not modify `../opencode`; it is a separate repository.
- Except for local Git work needed to isolate, verify and commit an accepted
  outcome as above, do not run Git or GitHub commands unless explicitly asked.
- Do not add dependencies unless explicitly requested.
- Never add or log secrets, bearer tokens, pairing credentials, or sensitive user data.
- Launch Google Chrome for automation with `--disable-features=MacAppCodeSignClone` (`scripts/perf/cdp.mjs` does). Without it each launch on macOS copies the 1.4 GB app into `$TMPDIR`, and a killed browser leaves the copy.
- Preserve unrelated worktree changes.
- Several agent sessions often work in the same checkout at once. Never `git stash` to compare against a clean tree or to test something: a stash takes every session's uncommitted work, and a session writing to a stashed file meanwhile makes the pop fail. Compare in a detached worktree instead (`git worktree add --detach /tmp/<name> HEAD`, then `bun install --frozen-lockfile` in it, a few seconds from Bun's cache). Do not symlink this checkout's `node_modules` into it: the workspace links inside (`packages/*/node_modules/@openchamber/*`) resolve back to this checkout, so tests there quietly mix both trees' code, and the source resolver refuses the foreign files.
- `changelog/` is read-only, and a fix, feature, or merged PR lands without a changelog line. Release notes are written only when the maintainer asks to update the changelog, through the `update-changelog` skill.
- Enforce security and correctness in core/runtime logic, not only UI visibility or prompts.

## Correctness Invariants

- Prefer authoritative state over heuristics.
- Derive live activity from live channels, not persisted history.
- Scope temporary fallbacks narrowly and clear them when authoritative state arrives.
- Never let fetch failure masquerade as authoritative empty success.
- Make partial results, rollback, cleanup, and stale-data behavior explicit.
- One failed entity must not erase or block unrelated complete entities.

## Communication

Answer in the language you were addressed in; code, comments, and docs stay in English.

Load the `communication-style` skill once, at the start of the session, before your first reply. It stays in context for the rest of the session: every reply, in any language, and every text people read follows it. Later turns use it as loaded; they do not load it again.

## Project Skills

Project skills live in `.agents/skills/*/SKILL.md`, and each skill's `description`
says when it applies. If your tool does not list skill descriptions, read them in
those files before you start. Pure code-reading or explanation needs no
implementation skills unless a specialized subsystem has to be interpreted.

## Validation

- Use `package.json` scripts as the command source of truth. Apply the validation timing and push gate in "Working in this repository" before the general guidance in `openchamber-change-discipline`.
- Before every commit of source changes, `bun run check:changed` passes (`scripts/check-changed.mjs` says what it runs). Fix the new findings; the pre-existing backlog stays out of scope unless the task is that cleanup. Never silence a rule, weaken severity, or launder types to make a check pass.
- A correction becomes a check. When the maintainer or a reviewer corrects how code is written, the fix includes a lint rule (`tools/oxlint/openchamber`) that catches the same thing next time, with the reason in the rule's message; when the correction is about what the code does, the check is a test of that behavior (`openchamber-change-discipline`, *Test Design*), never a test that reads source as text. A line in a skill is for what no check can decide.

## Pull Request Handoff

Before creating or updating a pull request, read `CONTRIBUTING.md` (*Pull Requests*) and fill `.github/PULL_REQUEST_TEMPLATE.md` with evidence for the final HEAD.

A **product decision** belongs to the maintainer and is settled before the code,
never inside the diff. A product decision is anything where two reasonable people
could disagree about whether it should exist or how it should behave: a new
button, panel, setting or command; a changed default; a shortcut or gesture that
now does something else; different wording, ordering or grouping in the UI;
anything that turns existing behavior on or off for everyone. Removing or
bypassing behavior the code marks as deliberate is one too, and there the first
question is whether it is a defect at all. A crash, wrong data, wrong text or
terminology, behavior that contradicts what it plainly claims, or a performance
fix that keeps behavior identical is a bug, not a product decision.

Where that decision is settled depends on who is working:

- **Working with the maintainer or a team member** (anyone with repository
  access): raise the product question in the session and get an answer there.
  The decision already happened off GitHub; no discussion thread and no link is
  expected on the pull request.
- **Working as an outside contributor**: the surest way is a feature request first, built once the maintainer marks it `accepted`, as `CONTRIBUTING.md` (*Before you start*) describes; the pull request links it with `Fixes #N` or `Part of #N`. A pull request without one stays open and the maintainer decides the feature in review, so its description names the product decision it carries.

Decisions already made are in `.agents/skills/triage-issues/references/product-stances.md`;
read it before proposing or building a feature, and add a line when the maintainer
decides something that will come up again.

When the call is unclear, ask before building. Deciding it silently is the one
thing that is always wrong.
