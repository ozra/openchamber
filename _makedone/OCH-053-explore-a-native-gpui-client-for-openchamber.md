---
status: refine
kind: overview
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-11-29 08:25
---
# Explore a native GPUI client for OpenChamber

## Goal
Assess a native chat client on the existing OpenChamber server. Target Android first, then Linux and Windows. Keep the desktop code portable to macOS without requiring macOS testing or packaging for the MVP. Share the Rust client and transcript logic across platforms. Give Android and desktop their own UI roots and navigation.

## Background

An existing Android reference app uses pinned `gpui-pre` and `gpui-pre-mobile` dependencies. Its activity, IME and reconnect handling are useful references. Its GPUI dependencies and UI are Android-only today. Verify that the same GPUI API revision works on Android, Linux and Windows before committing to shared widgets.

A read-only OpenCode 2.0.32 API sample covered 20 recent sessions and 458 message records. Assistant content included 505 tool parts, 214 reasoning parts and 119 text parts. Tool attachments included 5 PNG records. Message text included fenced code and Markdown tables. Both sampled `openchamber_render` records exposed an action but no HTML in stored tool input on the sampled API path. Verify live events and the authenticated OpenChamber proxy before selecting a preview design; a renderer cannot recover a payload that is absent.

## Requirements

- Select a project and then a model when starting a session. Use OpenChamber's project list and resolve models in the selected project context. Base session navigation on OpenChamber's In work, project history and Archive sections. Keep live execution status separate from work status. Reuse OpenChamber's work metadata and merge-patch endpoint for Track and Mark done: Done removes a session from In work and keeps it in project history. Let the server reopen eligible sessions on a new message. Archive and restore use the existing batch APIs and preserve the client's subtree behavior.
- Treat the Android composer as a primary screen. Hide the chat header while editing. Use the keyboard's actual visible bounds. Let multiline input grow into the available space and then scroll internally, keeping the caret, selection and Send accessible above the keyboard. Back closes the keyboard first and returns the header without losing the draft. Keep unsent drafts across session switches and activity recreation.
- Include speech-to-text dictation early in the Android composer. Insert the transcript into the editable draft and leave sending to the user. Keep the speech provider and microphone handling separate from composer widgets.
- Give projects, sessions, turns and messages stable semantic identities independent of the visual layout. Expose a UI-independent way to list, summarize and move through that hierarchy so a later voice client can read an overview, list main points or messages, and drill down or go back. Keep reusable voice navigation separate from both GPUI and OpenChamber-specific data. Full spoken navigation is later work and is outside the scope of dictation and the MVP.
- Preserve hierarchy inside messages too. Parse Markdown and supported static HTML into shared semantic blocks with heading levels, sections, paragraphs, lists and nested items, code, tables, and image captions or alt text. The renderer and future voice navigation read the same structure. A message without headings still exposes its blocks in reading order so voice navigation can skip to the next paragraph or list item.
- Keep a bounded recent transcript for sessions used in the last 2 hours, with instant warm switching, background reconciliation after reconnect and paged older history. Count visible messages or turns and cap bytes as well as rows.
- Draw on demand and batch streaming updates so an idle transcript does not keep rendering. Close the Android stream and stop retry timers when the app is no longer visible; reconnect and reconcile on return. Generation continues on the server. No wake lock or foreground service for chat in the MVP.
- Render Markdown, code, tables and images natively. Show tool status and errors with expandable results. Surface pending permissions and questions. Keep reasoning and routine bookkeeping out of the default reading flow. Unknown parts must not prevent the rest of the transcript from opening.
- Keep app chrome and scrolling native. Display available HTML as best-effort static native blocks. Prefer Markdown and images in client-scoped model guidance and discourage HTML and interactive render tools. Hand interactive pages and unsupported content off to the existing web client; no inline scripts, live widgets or global skill changes.

## Acceptance criteria
- [ ] A spike builds an Android APK and exercises a long prompt on a real phone: caret at both ends and in the middle, IME composition, paste, selection, Back, and rotation or activity recreation. The header is hidden during editing and the keyboard never covers the caret or Send. Verify an idle foreground chat, screen-off and background have no continuous render or reconnect loop, then resume a stream without duplicating messages. Build the shared code and a desktop shell on Linux and Windows early enough to catch GPUI revision drift.
- [ ] Mark done and Track in either client and verify the other client shows the same membership. An eligible new message puts a Done session back in work. Archive and restore remain separate.
- [ ] Representative transcript cases cover long text, tables, tool errors, image attachments and missing HTML. Verify where full render payloads are available live and after reopening, using a harmless fixture in a test session with approval.
- [ ] Compare scrolling and warm switching with the web client on the same data. HTML preview rows do not cause the chat to jump or capture the main scroll.

## Out of scope

- Replacing the server, embedding the entire web UI, and full browser or extension parity.

## Comments

### 2026-11-29 09:30 · oscar

Set kind=overview.
