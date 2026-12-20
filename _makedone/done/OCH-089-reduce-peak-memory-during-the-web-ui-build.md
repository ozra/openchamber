---
status: done
complexity: small
estimated_effort: 0.5
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-19 22:47
ended: 2026-12-20 09:46
---
# Reduce peak memory during the web UI build

## Goal
Lower peak memory during production UI builds without changing what browsers download.

## Background
The staged build transformed 9,050 modules and reached gzip size reporting. Skyfall's guard stopped Vite at 5,674 MiB RSS with 866 MiB available. This is a sample at termination, not a phase profile. Vite schedules compression for all eligible outputs together for its build log. The contribution to peak RSS is unknown.

## Requirements
Disable Vite's compressed size report in packages/web/vite.config.ts. Keep minification, assets, service worker and delivery compression unchanged. Measure Vite RSS, system memory available by phase and elapsed time during a staged build with the installed supervisor's build-only wrapper. Leave memory protections in place.

## Acceptance criteria
- [ ] Confirm the main build skips gzip reporting and produces usable web and mobile entry points with referenced assets.
- [ ] Report measured peak RSS and whether staging finishes. Distinguish the prior termination sample from a comparable baseline. If the guard still stops the build, identify the phase and propose the next step.

## Out of scope
Live swap, service restart, host configuration, changing build targets and disabling optimizations that affect downloaded code.

## Comments

### 2026-12-19 22:55 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=in-progress.

### 2026-12-19 23:10 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=review.

### 2026-12-19 23:11 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Disabled compressed-size reporting for the main Vite build. Two sequential Skyfall --build runs used the same wrapper and guard process, 9,050 modules and no reported throttling. The previous aborted run was under a different guard threshold. Before/after wrapper times were about 425/422 seconds, Vite high-water RSS 5,712/5,696 MiB. The 16 MiB difference is inconclusive with one pair. Minimum sampled system memory available (MiB): transform 1,729/1,421, bundle 1,447/1,480, rendering 653/710, gzip reporting 842/skipped. Phase labels follow log markers, so the second render interval includes final output. Main gzip report entries fell from 926 to zero. The separate service worker still reports its size. All 1,411 staged files matched by path and SHA-256. All direct local assets of index.html, mobile.html and mini-chat.html resolve. Live entry hashes and service PID unchanged. No swap. Next candidate for investigation: memory retained at the transform-to-render boundary.

### 2026-12-20 09:46 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Oscar accepted the live work and requested a local commit including tickets. The mobile grid is served by the live mobile bundle. The build changes run during staging and need no service restart.

### 2026-12-20 09:46 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d705060afffek61p52bhzyGpKI)

Set status=done; moved to done/.
