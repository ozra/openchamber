---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-24 09:32
complexity: medium
estimated_effort: 2 dev-days
---
# Mobile quick sessions for typing and dictation

## Goal
Capture an idea in one tap from any mobile session. Both shortcuts open a fresh draft in one user-selected project, such as chattish, regardless of the current project.

## Background
Switching projects and starting dictation takes several taps while the user is trying to remember an idea.

## Requirements
Place New and New with dictation immediately to the right of the mobile menu button. Give each its own visibility switch and both a shared project selector in session settings. Reuse explicit project drafts and existing dictation, including microphone permissions.

Keep only the context ring at the right of the mobile session header, regardless of shortcut visibility. Move Open workspace into the ring's popout. Keep the uncommitted changes indicator visible on the ring and label the workspace action accordingly. Retain direct Workspace access where the ring is absent, such as run overview.

Tighten spacing in this header only. Remove the gap between adjacent icon buttons and halve horizontal padding at the screen edges and around the title. Keep the current icon sizes and full, non-overlapping tap targets.

## Acceptance criteria
- [ ] Choose chattish, then start either action from another project without a project prompt. Preserve the previous session and unsent work.
- [ ] New opens the keyboard. New with dictation opens the draft and starts listening immediately without the keyboard or a second tap once permission is granted. Never send automatically.
- [ ] Each visibility combination and the destination survive reload. A missing project never silently redirects input.
- [ ] With both shortcuts visible on a narrow phone, the title truncates before controls overlap. Tapping the ring then Open workspace closes the popout and opens the existing workspace.

## Out of scope
Desktop header changes and changes to ordinary New session defaults.

## Setup
Hide both buttons until the first project selection under Settings > Sessions > Quick sessions. Then show both. Preserve individual visibility choices on subsequent project changes.

## Comments

### 2026-12-24 09:46 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Set complexity=medium; estimated_effort=2 dev-days; status=ready.

### 2026-12-24 09:53 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Oscar requested only the context ring on the right, Workspace inside its popout and tighter icon spacing. Updated requirements after checking the mobile header and metadata popout. Pending implementation and phone verification.

### 2026-12-24 09:53 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Set status=in-progress.

### 2026-12-24 09:53 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Approved. Keep the existing mobile header and metadata popout as shared owners since their roles stay intact. Isolate fork controls beside them. Use registry settings, explicit project launch and existing composer dictation, no parallel state owners.

### 2026-12-24 10:08 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Implemented mobile Quick sessions, settings and search, independent visibility, explicit destination and compact header with Workspace in metadata. Review found run overview covering the new draft and inline comments following the folder. Both fixed with regression tests. Browser testing found deferred focus reopening the editor after dictation started. Fixed and retested from a different project and run overview. Isolated Chromium at 360 px: selected chattish, checked persisted setting after reload, typed, restored previous unsent text, saw Listening with a test microphone and no editor focus or send, verified Workspace, title truncation, dark mode and mirrored layout. Focused header, launch, composer and settings checks passed. No deployment. Physical phone keyboard, permission and real transcription checks and user acceptance pending. Approx. 650 added lines including 245 test and 25 guard lines across UI, registry, snapshots and docs.

### 2026-12-24 17:21 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Set status=review.

### 2026-12-24 17:21 · OpenCode (GPT-6.3 Astra, ses_d589e9bcdffeT2dxG6qSKBmaoP)

Deployed. Oscar reported LGTM on the running UI after the observation window. Awaiting optional check selection.
