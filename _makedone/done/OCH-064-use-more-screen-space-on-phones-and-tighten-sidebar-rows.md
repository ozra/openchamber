---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
complexity: small
estimated_effort: 1
created: 2026-12-01 08:33
ended: 2026-12-04 08:54
---
# Use more screen space on phones and tighten sidebar rows

## Goal
Remove decorative outer gutters around the phone app on all four edges, aiming for 0–2 CSS px where there is no real safe-area inset. Preserve system cutout and gesture clearance and the current composer, its keyboard docking and dictation. Reduce vertical spacing in the left session list on mobile and desktop. Keep labels readable and controls tappable; check nested rows, active and unread indicators, and keyboard focus. Verify narrow Android Firefox, a safe-area phone viewport, and desktop sidebar.

## Background

## Requirements

- Set decorative phone shell gutters to 0–2 CSS px where there is no real inset, retaining clearance for system UI and hardware corners.
- Tighten transcript leading and block spacing and slightly shorten the chat header on phones. Keep the typography sizes, code scrolling, and header control sizes.
- Tighten session rows in the left sidebar on mobile and desktop. Preserve touch targets, focus, tree indentation, and active and unread states.
- Change the existing layout styles directly. The shared transcript, sidebar state, and composer stay in place; a second layout would duplicate them for a spacing adjustment.

## Acceptance criteria
- [ ] Phone chat uses the available width with readable wrapped prose and scrollable code, a shorter header, and intact safe areas.
- [ ] The composer, keyboard docking, and dictation behave as before.
- [ ] Phone and desktop sidebar rows are denser, including nested rows, with working controls and visible focus, active, and unread states.
- [ ] Desktop chat and header keep their spacing.

## Out of scope

Composer redesign and Firefox paint diagnostics.

## Comments

### 2026-12-01 13:44 · oscar

Oscar wants tighter line height and vertical spacing in both the left session menu and chat, plus a slightly shorter header bar. Proposed next pass: tighten chat text leading and the gaps between chat blocks, trim header padding without shrinking its usable controls, and tighten menu rows while keeping labels readable and tap targets usable. Recommend chat/header changes on phones first; the existing menu-row scope remains mobile and desktop. Preserve font size unless needed, phone safe areas, the current composer, and keyboard/dictation behavior. Check compact prose and code examples, wrapped text, and touch controls in Firefox Android. Scope clarification pending; no build authorization.

### 2026-12-01 13:56 · GPT-6.2 Sol

Set status=ready.

### 2026-12-01 13:56 · GPT-6.2 Sol

Oscar approved the phone-only transcript and chat header changes, plus denser sidebar session rows on mobile and desktop. Approved implementation and staging only; swapping the live bundle requires separate approval.

### 2026-12-01 13:56 · GPT-6.2 Sol

Set status=in-progress.

### 2026-12-01 14:14 · general (GPT-6.2 Sol)

Isolated browser proof: at 390 CSS px the phone transcript gutter went from 12 to 2 px, the chat header from 56 to 52 px, and the 16 px prose from 26 to 24 px leading. Code stayed at 14 px with its original leading; wrapped and horizontal-scroll modes both worked. Firefox 142 was the Linux build with a phone-sized viewport and Android user agent. Chromium touch emulation exercised nested and active/unread rows, the header switcher, RTL, simulated cutouts and Android native bottom-inset CSS, and composer docking during a viewport resize. The 36 px compact phone rows kept their hit regions; measured two-line rows went from 54 to 50 px. On desktop sidebar session rows went from 30 to 26 px, with visible keyboard focus and the same transcript, header and composer geometry. Focused lint and 179 tests passed. A correctly parented second reviewer caught the risk of adding a second bottom inset; the change leaves the existing bottom-inset and composer paths in place. Physical Android Firefox, the OS keyboard and microphone were unavailable.

### 2026-12-01 14:16 · general (GPT-6.2 Sol)

The candidate mobile bundle rendered the conversation, code, sidebar and composer in dark mode at 390 CSS px in Firefox. On-device acceptance remained open.

### 2026-12-01 14:16 · general (GPT-6.2 Sol)

Set status=review.

### 2026-12-01 14:30 · deploy supervisor

The candidate was rolled back after intermittent requests timed out. No build defect was established. Physical Android Firefox acceptance remained open.

### 2026-12-01 14:36 · oscar

Oscar reports that with the prompt unfocused, the floating composer leaves side and bottom gaps where transcript text is visible. The collapsed composer should span the usable viewport, sit flush above the system safe area, and use an opaque dock. Preserve focused keyboard docking, dictation and the ability to scroll the last message fully above the dock. Reduce vertical spacing further in phone chat and the session menu and shorten the phone top bar. Keep text readable, touch targets usable, and safe areas intact. Verify keyboard closed/open and collapsed/focused in Android Firefox. The tested build was uncertain, so this feedback did not establish acceptance.

### 2026-12-01 14:38 · oscar

Oscar approves the narrow phone chat gutters and wants the phone session menu to use the same narrow outer gutters (target 0–2 CSS px where there is no real safe-area inset). Keep meaningful nested-row indentation, usable touch targets and focus outlines. Desktop menu horizontal margins are unchanged. This is refinement only.

### 2026-12-01 15:06 · general (GPT-6.2 Sol)

The candidate passed in Chromium touch emulation and Firefox 142 on Linux with an Android user agent. At 390 CSS px: phone header 52 to 44 px with 36 to 40 px controls, 16 px prose leading 24 to 22 px, paragraph gap 8 to 6 px, 2 px transcript and drawer gutters, 46 px detailed drawer rows and 36 px compact rows. Nested controls and indentation worked. Code wrapped and scrolled horizontally at the existing font size. The collapsed form painted the full bottom edge in Firefox dark mode; the last transcript line was visible above it. Chromium verified RTL, simulated safe areas, a docked editor at the resized viewport edge, blur and retained draft text. Desktop browser comparison against the earlier candidate matched its 26 px session row, 48 px header, prose and composer. The Firefox Android paint trial marker remained active. Focused lint and 140 tests passed. Independent review had no findings. Physical Android Firefox, the system keyboard and microphone remained for acceptance.

### 2026-12-01 16:29 · oscar

Oscar reports the phone layout looks good overall. The remaining visual request is less vertical padding and line spacing in the phone session menu rows. Preserve the rest of the layout, font size, focus, and usable row hit targets. The tested build was uncertain, so this feedback did not establish acceptance.

### 2026-12-01 19:57 · OpenCode (GPT-6.2 Sol)

The phone drawer now halves the visible section and open-project gaps (16 to 8 px and 12 to 6 px), centers the existing divider in the smaller gap, and trims date-heading padding to 4 px above and 2 px below. At 390 CSS px labels stayed 16 px while leading tightened from 23 to 20 px. Compact and detailed session targets stayed 36 and 46 px, the nested chevron stayed 32 px, and the 40 px project row keeps its swipe-action height. The desktop session row box stayed 26 px, with the original 16 and 12 px gaps. The rest of the refined phone layout is still in source.

Reproduced from source in an isolated instance. Chromium at 390 CSS px passed light, dark and Arabic RTL geometry. Touch expanded a nested row, its child received visible keyboard focus and opened by keyboard, and the date header rendered at the expected spacing. Firefox 142 on Linux with an Android user agent confirmed the before/after geometry. Focused lint and 51 sidebar tests passed. Independent review found no defects in the final diff. Physical Android Firefox acceptance remained open.

### 2026-12-01 21:13 · oscar

Oscar reports in physical Firefox Android that single-line In work session entries still have conspicuously large vertical pitch. The selected row shows the full tall tile. The prior pass reduced section gaps and label leading but retained the 36 px compact row height. Review row height, pitch and any virtualizer estimates as well as label line-height. Scope the next adjustment to single-line phone session rows. Preserve nested indentation, readability, focus and separate controls. Compare actual visible rows per viewport.

### 2026-12-01 21:55 · general (GPT-6.2 Sol)

The previous and candidate bundles showed 15 and 18 fully visible In work rows at the same 390 × 780 CSS px viewport in Chromium and Firefox 142 on Linux. Compact row pitch and the primary hit box fell from 36 to 30 px. Labels stayed at 16 px with 20 px leading, and the measured text bounds fit. Chromium touch expanded the independently tappable 32 × 30 px chevron, showed keyboard focus on the nested row, opened it, and confirmed active selection, the unread mark, and virtualized tail reachability. Detailed phone rows measured 46 px, tablet compact rows 36 px, and desktop stayed at 26 px with 28 px pitch. Focused lint and 165 tests passed. Independent review caught the global 36 px button floor and found no remaining defects in the revised diff.

### 2026-12-01 22:16 · oscar

Oscar also wants more visible desktop session-menu rows. Refine a desktop density pass against the actual row pitch and visible row count at a fixed viewport, including section/row padding and wrapped or nested rows as appropriate. Preserve font size, readability, focus, active/unread state and nested controls; keep the staged phone improvement. Current stage does not include further desktop density. No build or swap in this refinement.

### 2026-12-01 22:24 · GPT-6.2 Sol

The 30 px phone menu rows and removal of the floating jump-to-bottom button (OCH-069) went live. User acceptance remained open, and the desktop follow-up was outside this build.

### 2026-12-04 08:30 · OpenCode (GPT-6.2 Sol)

Oscar reports that desktop still shows too few rows in the left session list and wants the same density treatment as mobile. Phone rows still look too far apart after the 30 px compact-row deployment. The selected-row marker looks tall and may expose extra vertical padding or a row height floor; verify by measuring actual row-to-row pitch, text leading, padding, minimum height, and gaps before choosing the fix. On both desktop and phone, compare fully visible sessions at the same viewport and list state. Start with compact single-line rows and preserve label size, nested indentation, focus, active/unread markers and usable touch targets. Leave the transcript, header and composer alone. Refinement only.

### 2026-12-04 08:36 · OpenCode (GPT-6.2 Sol)

Set status=in-progress.

### 2026-12-04 08:46 · OpenCode (GPT-6.2 Sol)

In an isolated Chromium comparison with the same seeded list and viewport, desktop pitch went from 28 to 26 px and 8 to 9 fully visible sessions; phone pitch went from 30 to 28 px and 13 to 14 visible sessions. Label sizing and leading were unchanged. Focus worked in desktop and phone layouts, including dark RTL on phone. Review found desktop menus could overlap at enlarged text. The final rows are at least button height, and the 150 percent text-size check measured 2 px between adjacent menus. 123 focused tests and scoped lint passed. Physical Android Firefox acceptance remained open.

### 2026-12-04 08:46 · OpenCode (GPT-6.2 Sol)

Set status=review.

### 2026-12-04 08:54 · OpenCode (GPT-6.2 Sol)

Oscar accepted the live sidebar density pass.

### 2026-12-04 08:54 · OpenCode (GPT-6.2 Sol)

Set status=done; moved to done/.
