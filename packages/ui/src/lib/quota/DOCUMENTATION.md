# Usage provider client

## Ownership

This module owns usage-provider parsing, bounded quota reads, model-family defaults and compact display formatting. The server owns credentials and upstream usage requests.

## Invariants

- An unknown authenticated-provider inventory triggers reads of every provider because unknown does not prove absence. Deadlines cover response bodies and transports that ignore abort, preventing one preliminary inventory from blocking every quota result.
- Extension-provider lists are accepted whole or fail whole so malformed data cannot silently hide a provider. Supported names and icons match manifest parsing, and built-ins precede extension entries in server order.
- Gemini defaults recognize launch IDs and dotted or hyphenated minor versions, while earlier generations and embedding aliases stay out. Anthropic reports only models with plan limits, and Zen reports models actually served, so every reported model remains enabled by default.
- Narrow reset and usage labels retain the full value in tooltips. Missing grant type stays omitted on the wire so the server applies its `GLOBAL` default.
- Spending amounts cross the wire as structured values and are formatted as money and labels in the active locale. An amount the server could not read stays visibly unknown; it never becomes zero.
- Expanded Work Status has a separate parsed account snapshot. A failed read never masquerades as a successful empty account list, and no other quota surface consumes it.
- Both compact selectors take OpenRouter's cap keys and fallback row from `openRouterSpendSelection` in `windowKeys.ts`, so a cap whose spent amount is unknown still ranks ahead of the monthly total. It returns null for every other provider: the quota SDK lets an extension name a window `monthly_total`, and that window keeps the generic selection. No surface finds that row by its translated label or provider name.
- Reset labels keep their absolute form as the fallback: a relative countdown exists only for a reset still in the future, and a passed or missing timestamp always reads as the clock time. Callers that show the countdown re-render it on the shared minute ticker.

## Decisions

### Why pace uses the current reset window

Pace subtracts the percentage of time elapsed from the percentage used. It
infers the start from the absolute reset time and duration; a reset countdown
captured at fetch time drifts between refreshes. The calculation takes `now`
as input and allows up to 5 seconds of clock skew before the start. Missing,
non-finite, inconsistent or expired data falls back to ordinary usage
thresholds. For a valid window, ahead of pace uses the warning tone; on or
behind pace uses the safe tone. Mounted readouts share one visibility-gated
second clock so polling does not multiply with the number of rows.

### Why only used-percent labels carry a pace suffix

A signed percentage-point delta describes consumption against time. A
remaining balance, count or structured value keeps its tone but omits that
suffix. The value and its bar share one resolved tone. Visible and spoken
pace use the same rounded magnitude, preserving the sign down to 0.1 points
so a nonzero delta does not read as on pace.

### Why a relative reset label keeps the clock time behind it

A countdown answers "how long is left", while the clock time answers "when exactly". A past reset or a missing timestamp has no countdown, so the row falls back to the absolute label. The work status tooltip keeps the full absolute label even in relative mode. Cards that already show pace reuse its clock for the countdown.

### Why Claude reset labels round to the nearest minute

Claude can report a reset a second before the minute boundary. Truncating seconds makes the label jump back by a minute. Round only the display time so the provider timestamp stays intact. The short label keeps the clock through the 7-day cutoff minute so rounding does not hide it early. A reset that already passed is not rounded, so one a few seconds before midnight never reads as the upcoming one.
