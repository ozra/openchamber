---
status: in-progress
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-11-04 10:23
---
# Dictation keeps the draft visible and inserts at the cursor

## Goal
While dictating, the composer overlay covers the whole composer, so an existing draft (typed, pasted or dictated earlier) looks deleted, as if dictation will replace it. On accept, the transcript is appended to the end of the draft (appendInlineText in ChatInput handleDictationInsert / handleDictationInsertAndSend), not inserted at the caret. Reported by oscar 2026-11-04 after OCH-051, when alternating dictation with manual edits and pastes. Goal: it is obvious during dictation that existing text stays, and Insert puts the transcript at the cursor position (or replaces the selection) the draft had when dictation started. Open questions: (1) show the draft dimmed/read-only above the live preview, or a short 'adds at cursor' hint, or a smaller overlay that leaves the draft visible; (2) Insert-and-send: insert at the cursor too, or keep appending; (3) inline notes/todo dictation: same rule; (4) spacing rules at the insertion point (add a space/newline as appendInlineText does at the end). Product decision for oscar before implementation.

## Background

## Requirements

## Acceptance criteria
- [ ]

## Out of scope

## Comments

### 2026-11-04 10:27 · oscar

oscar 2026-11-04 decisions: (1) Insert and Insert-and-send both insert at the cursor; send only adds sending without the extra click, editing behaviour is identical. (2) Inline dictation: map to its own UX. Finding: the only host is KnowledgeComposer (add-entry field in project Notes, Todos and Plans). There is no overlay there; the field stays visible and the mic turns into discard/insert while recording, so the 'draft looks deleted' half does not apply. The transcript is appended with a space (current.trimEnd() + ' ' + spoken), then normalize() turns newlines into spaces for one-line fields and slices to maxLength. Proposed mapping: insert at the caret/selection captured when dictation starts, with the same spacing rule as the composer; when the result exceeds maxLength, trim the inserted transcript, not the text after the caret. No live preview there today (OCH-051 left inline presentation unchanged); stays out of scope unless oscar asks. Remaining open: composer presentation during dictation (proposed: existing draft shown dimmed above the live preview with a marker at the insertion point).

### 2026-11-04 10:28 · oscar

Set status=ready.

### 2026-11-04 10:28 · oscar

Set status=in-progress.

### 2026-11-04 10:39 · oscar

Implemented 2026-11-04. Composer: ChatInput records draft + selection on dictation start (editor selection, or last reported caret when the mobile pill has no editor); overlay shows the draft dimmed with the live text and a primary-colour marker at the insertion point, scroll-follows the marker; Insert and Insert-and-send splice via new insertInlineTextAt/splitAtSelection in composer/text.ts (selection replaced; end-of-text keeps appendInlineText behaviour); a draft changed since start gets the transcript appended. Notes/Todos/Plans: InlineDictationButton gains onStart; KnowledgeComposer inserts at the remembered caret/selection, one-line fields flatten newlines, over maxLength the transcript is shortened, never the text after the caret. Mobile comment composer unchanged (own draft path). Docs: composer and dictation DOCUMENTATION.md. Validation: 7 new text tests; 96 composer/dictation tests pass; check:changed passes. In Chromium with a fixture microphone, placing the caret before 'omega' in 'alpha omega' showed a dimmed draft and marker. Insert produced 'alpha <transcript> omega' without page errors.

### 2026-11-04 17:33 · deploy supervisor

The dictation connection passed its release check. User review of the dimmed draft, insertion marker and cursor insertion remained pending in the composer and in Notes, Todos and Plans.
