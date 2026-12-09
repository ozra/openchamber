---
status: review
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-049]
created: 2026-12-07 18:56
complexity: small
estimated_effort: "0.25"
---
# Show category icons and trailing child markers in In work

## Goal
Use existing projects as categories; show the configured colour and icon before the title, and put the child-session chevron after it.

## Background

The current upstream product stance calls for project icons in In work. Verify where the live fork loses them before changing the row renderer.

## Requirements

- Use the existing project identity and icon metadata. Keep directory mapping, persistence and session behavior unchanged.
- Keep the visible Projects label. The intended workflow is to start sessions with the plus next to a project, track active sessions in In work, and open Projects to browse history. Preserve those entry points.
- Use the existing row rendering path. This is a narrow presentation change, with no second project model or new colour preference.

## Acceptance criteria
- [ ] In work displays the configured icon in its chosen colour immediately before the session title, without hover.
- [ ] The expand/collapse marker follows the title only on rows with child sessions. Keyboard access, row selection and toggling still work, including with long titles on narrow screens.
- [ ] Verify the layout and interactions in the browser and get user acceptance.

## Out of scope

- The broader theme and colour preference tracked separately in OCH-049.

## Comments

### 2026-12-07 19:04 · OpenCode (GPT-6.2 Sol)

Set status=in-progress; depends_on=[]; complexity=small; estimated_effort=0.25.

### 2026-12-07 19:10 · OpenCode (GPT-6.2 Sol)

Implemented the In work session-row layout for compact and detailed desktop and phone rows. The title uses the session’s resolved project owner, including cross-project children. The disclosure is separate from the title action and has room beside hover actions. Focused sidebar and composer tests pass (21), and the touched UI files pass lint. Final build and browser check are pending; no swap.

### 2026-12-07 19:24 · OpenCode (GPT-6.2 Sol)

Final build staged without restart. Isolated Chromium on the previous live bundle reproduced the missing icon and leading marker. On the final staged bundle the coloured icon immediately preceded the title and the disclosure was its following sibling. Enter expanded children, click collapsed them, and leaves showed no marker. At a 390 px touch viewport the icon and chevron fit, and tapping expanded without closing the drawer. The 13 mobile-row tests and the 21 focused desktop-row/composer tests passed; the touched files passed lint. Awaiting live swap approval.

### 2026-12-07 19:24 · OpenCode (GPT-6.2 Sol)

Set status=review.

### 2026-12-07 22:44 · OpenCode (GPT-6.2 Sol)

The build went live. User verification of the sidebar and composer paging on that build remained open.
