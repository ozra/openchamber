---
status: done
complexity: medium
estimated_effort: 1
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: [OCH-089]
created: 2026-12-20 00:34
ended: 2026-12-20 09:47
---
# Speed up repeat web UI builds and lower peak RAM

## Goal
Reduce edit-to-refresh time for small UI changes on Skyfall while preserving production output and build safeguards.

## Background
The last staged build spent about 355 of 422 seconds transforming 9,050 modules. Vite reached 4,960 MiB RSS during transformation and peaked at 5,696 MiB during rendering. The React Babel cache currently runs only on the dev server. Its potential benefit in production is unknown.

## Requirements
Profile transform work and memory through rendering. Test reusing unchanged React transforms across production builds if the profile warrants it. Isolate production entries, bound disk usage, invalidate on source, configuration and toolchain changes, and rebuild on missing or invalid entries. Investigate peak RAM separately if faster transforms do not lower it. Keep the existing guarded staging path and production optimizations.

## Acceptance criteria
- [ ] Compare repeated baseline, cold and warm runs, including a one-component edit. Record time, peak RSS, available memory, swap and cache hits. Aim for at least 25% faster warm builds and 10% lower peak RSS, with neither metric regressing.
- [ ] Compare staged output hashes against uncached builds of identical inputs before and after the edit. Test invalidation and recovery from corrupt entries.
- [ ] Keep only reproducible improvements. Report missed targets separately.

## Out of scope
Live deployment, service restarts, changing host protections, adding dependencies or running a persistent preview server.

## Comments

### 2026-12-20 00:45 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=ready.

### 2026-12-20 00:45 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=in-progress.

### 2026-12-20 01:38 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Skyfall guarded staging only. Fresh baseline 420.81 s / 5503 MiB peak Vite RSS (previous baseline 422 s / 5696 MiB, different output so excluded from percentages). Transform reuse alone 184 s / 5639 MiB. Skipping intermediate maps and needless chunk parsing 155 s / 5327 MiB. Loading locale slices early 136 s / 5017 MiB. Building the viewer first with cached transforms 130 s / 4808 MiB, 6197 main and 111 viewer hits. Final checksummed 62 MiB cache: cold 342.83 s / 4982 MiB; warm 128.04, 128.28, 126.65 s / 4800, 4824, 4815 MiB. Minimum available 856 MiB baseline vs 1394–1520 warm; Vite swap 163 vs 0 MiB. All 1411 files identical. A temporary SessionTileMenu load edit added one cache entry and reached the mobile chunk in 131.97 s / 4877 MiB vs cache disabled 336.06 s / 5013 MiB, identical edited outputs. Removed probe, restaged clean twice. No live swap. 19 tests and targeted tsc passed. Review found NODE_ENV mismatch, now limited to production with regression test. About 165 code/test lines added (55 test, roughly 15 defensive) plus 6 docs. Logs and hashes: /tmp/opencode/och90. For acceptance, time the next small UI change using the regular staged build.

### 2026-12-20 01:39 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=review.

### 2026-12-20 09:46 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Oscar accepted the active build improvements and requested a local commit including tickets.

### 2026-12-20 09:47 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=done; moved to done/.
