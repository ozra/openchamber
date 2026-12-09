---
status: dropped
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-11-03 21:34
complexity: medium
estimated_effort: "1"
superseded_by: OCH-052
ended: 2026-11-19 12:38
---
# Reliable long dictation with live transcript updates

## Goal
Support 30 to 120 seconds of dictation on a stationary, foreground phone without view switches. Show completed segments while recording and retain audio plus completed text after failure. The user authorized implementation and explicitly requested replacing the deliberate hidden-partial behavior.

## Background

## Requirements
- Show cumulative provisional transcription in the existing composer overlay during recording and finalization, replacing revisions in place. Keep the existing committed preview for HTTP and local providers.
- Add an explicit native streaming provider using the configured STT base URL and model through the authenticated OpenChamber server. Preserve URL guards, enterprise restrictions, origin/auth and optional STT key scoping. No browser-to-LAN connection or remote service changes.
- Show Starting until microphone permission, context resume and first usable audio callback complete. Preserve opening samples while the upstream connects. Cancel and unmount must release pending capture safely.
- Native replay must be explicitly requested, bounded and paced at real-time speed. Preserve audio and preview on failure; no automatic native reconnect/retry loop.
- Preserve the underlying draft and user edits. Insert or send the transcript once on confirmation; recovery inserts once or explicitly replays retained audio.
- Keep PCM audio and completed text on transport/transcription failure. Do not add speculative retry loops.
- Investigate the exact flush-error branch and nearby start/drain races. Preserve English/Swedish automatic routing.
- Direct shared modification: the requested behavior applies to the existing composer. Audio, transport and draft ownership stay shared.
- Runtime scope: web, Electron, hosted mobile and Capacitor use the same overlay and existing authenticated socket. VS Code remains explicitly unsupported.

## Acceptance criteria
- [ ] Focused tests cover concurrent start, failed drain, ordered segment work and retained replay audio.
- [ ] Public recorded-audio 30 and 120 second tests complete with ordered final text.
- [ ] Phone acceptance confirms visible updates before stop, safe draft insertion and failure recovery without duplicates.
- [ ] Windows Firefox onset test with numbered opening words confirms actual capture readiness; compare immediate speech against waiting 2 seconds.
- [ ] Focused tests cover delayed permission/context, startup cancellation, native cumulative revisions/final ordering, errors and paced replay. Measure live first-text and update latency separately; auto language detection may take 4–8 seconds.

## Out of scope
- Phone background/lock, navigation/view switching, new dependencies, deployment and speculative automatic reconnect policies.

## Comments

### 2026-11-03 21:38 · oscar

Set complexity=medium; estimated_effort=1; depends_on=[]; status=ready.

### 2026-11-03 21:38 · oscar

Set status=in-progress.

### 2026-11-03 21:41 · oscar

Coordinator baseline validation against the running public instance: paced mono PCM16 synthetic English speech over the authenticated public dictation WebSocket passed at 30 s and 120 s. First committed transcript at 15.5 s, subsequent updates roughly every 15.8 s, final received 0.4 s after finish. Long baseline produced 266 words. This does not reproduce the phone flush failure; journals have no corresponding dictation error. Public proxy aggregate errors show no dictation timeout or premature-close category. User explicitly approved temporary OpenChamber downtime for installing tested changes via skyfall-build-openchamber-ui. Current web dist saved for rollback in /opt/staging/OCH-051/web-dist-before.tgz. Synthetic probe/log are in the same staging namespace.

### 2026-11-03 21:45 · oscar

Implemented live committed-segment preview in the existing composer overlay during recording and finalization. The draft remains unchanged until acceptance, so final text and recovered text use the existing single insertion path. Preview follows the end until the user scrolls away. Sender shares concurrent pending starts, wakes drain waits on disconnect/reset and rejects finalization against a changed stream. OpenAI-compatible sessions serialize committed segment HTTP requests and suppress queued work plus late responses after close. Existing SDK retry policy and English/Swedish routing are unchanged. The exact reported flush exception is raised only while retained unsent chunks exist and connection, stream id or readiness is missing. No live evidence establishes which state was lost in the reported incident; source inspection found an initial ready callback could start a second stream and a disconnected drain could otherwise remain asleep. Focused validation passed: sender 3 tests, compatible-session real HTTP fixture 2 tests, stream-manager 14 tests, dictation insert-and-send 3 tests; node --check on changed server JS passed. Early sender test runs timed out because Bun's rejects matcher blocked before the fixture disconnected; the fixture now disconnects before matching the rejection. No broad checks, build, deploy or restart. Coordinator owns public 30/120 second audio tests and combined static checks. User acceptance still needs phone preview, scrolling, final insertion, retry and salvage without duplication. Recovery remains mounted-memory audio/text, not reload persistence. Inline notes/todo dictation presentation is unchanged.

### 2026-11-03 21:45 · oscar

Set status=review.

### 2026-11-04 06:44 · deploy supervisor (och-deploy-SKYF-025-20261104-074048)

The OCH-051 dictation changes went live with the SKYF-025 deploy on 2026-11-04 07:44 (wrapper exit 0, healthy). They are ready for oscar's review on och.campbell.nu.

### 2026-11-04 06:57 · oscar

2026-11-04 follow-up: read revised skyfall deployment rules. Future changes must build with skyfall-build-openchamber-ui --build, obtain a fresh swap go, then use skyfall-deploy-openchamber-detached; no custom deploy/recovery wrapper. Prior wrapper failed because PATH omitted /usr/sbin, so both runuser calls failed after stopping OpenChamber. Recovery/build was subsequently completed by the deploy supervisor at 07:44. Current existing browser probe passed against public UI at phone-sized viewport: live preview appeared before Insert transcript, insertion completed, no horizontal overflow and zero page errors. User still reports no live text; clarify main chat composer versus inline notes/todo control and whether tab reloaded since morning deploy. Speech Lab uses /v1/stt/stream with provisional rolling redecodes after at least 2 s new audio; auto language routing typically waits 4 s, or up to 8 s when confidence is low. OpenChamber compatible mode transcribes committed 15–25 s segments via HTTP, so these are different latency contracts. Refine follow-up for Speech-Lab-like provisional updates in a separate read-only preview until accepted; preserve existing draft and recovery. No implementation or deployment authorized for the expanded faster-streaming follow-up.

### 2026-11-04 07:00 · oscar

User follow-up: confirmed live preview appears, but 15–25 s latency is unacceptable. Wants Speech-Lab-like provisional updates promptly and reports missing first few words. Reports a similar historical Speech Lab issue in Windows Firefox while Linux was fine. Refine next scope: connect OpenChamber to the existing fleet streaming STT backend through its authenticated server boundary; cumulative provisional preview separate from draft, revised in place and inserted only on acceptance; preserve auto sv/en, 30–120 s recording, finalization and recoverable audio. Measure actual first-text and subsequent-update latency; existing streaming LID waits 4–8 s in auto mode so do not promise instant first words. Investigate capture onset separately with numbered opening words, comparing captured beginning to transcript and capture-ready UI state. Current hook marks recording before awaiting getUserMedia/AudioContext setup, which may invite speaking before capture is ready, but this is only a hypothesis. Historical SPEECH-AUDITIONS.md describes Firefox playback onset loss of TTS, not proven microphone capture loss; Windows Firefox retest was pending. Need user browser/device for the current onset loss and whether waiting before speech prevents it. No new implementation/deployment authorized yet; fresh swap approval required after build.

### 2026-11-04 07:00 · oscar

Set status=refine.

### 2026-11-04 07:06 · oscar

Set status=in-progress.

### 2026-11-04 07:07 · oscar

Coordinator browser baseline reproduced premature capture readiness on 2026-11-04: the delayed-getUserMedia fixture held microphone setup unresolved, yet the deployed phone-sized composer overlay already displayed Listening. Output: permission_pending shows_listening=true, permission_granted=false; releasing setup then showed Listening normally. Fixture cancels without inserting/sending. Script and sanitized log: /opt/staging/OCH-051-validation-20261104/capture-readiness-probe.py and capture-readiness-baseline.log. This supports the startup-status fix; it does not independently prove Firefox Windows audio loss. User confirms waiting 2 seconds prevents missing opening words there. Implementation authorized for native provisional streaming plus correct capture-ready state; no swap authorized until successful build is presented and a fresh go is received.

### 2026-11-04 07:12 · oscar

Independent native-backend validation completed: real-time 30 s and 120 s sessions produced first provisional text at 4.27 s, subsequent updates about every 2 s, and finalization tails 0.17–0.18 s. Repeated-sentence fixture exposed the existing native overlap trimmer deduplicating deliberate repetition, so those runs validate transport/timing only. A separate 109.7 s varied synthetic narration streamed for 110 s preserved both opening phrase (One, the copper kettle stands beside the window) and final sentence (This last sentence marks the end of the recording). First text 4.24 s, 54 revisions, final tail0.12 s. Normalized reference292 words vs recognized295, 8 word edits/2.7 percent raw WER including spoken-number formatting. This is synthetic English/Linux evidence, not a Firefox Windows microphone or Swedish accuracy result. Scripts, WAV, reference and sanitized logs are under /opt/staging/OCH-051-validation-20261104. No changes to backend/gateway/services.

### 2026-11-04 07:27 · oscar

Expanded scope explicitly authorized by user: native provisional streaming and Windows Firefox capture readiness. Requirements were refined with depends_on=[], complexity=medium and estimated_effort=1, moved ready, then in-progress before source implementation. Added explicit native-streaming provider reusing configured STT URL/model/language/key; generic HTTP and local providers remain available. Native continuous contract bypasses offline segmentation and silence clearing, filters stale revisions, treats window-final as preview and finalizes only on done. Same authenticated runtime socket, origin/URL-token gates and relay path remain; URL guard and enterprise restriction are enforced before upstream dial, redirects refused and no environment OpenAI key fallback. Capture shows Starting until permission, successful context resume and first running callback from a live unmuted track; opening PCM is retained before readiness. Pending permission/resume and stale starts are canceled safely. Native replay captures original provider options, paces retained audio in client and server, bounds queue/audio/time, and uses explicit recovery. Active errors retain audio/preview; final empty text is authoritative; cancel guards prevent late insertion. Inline notes/todo failures now require explicit retry, insert or discard instead of auto-inserting provisional text. Owning dictation docs updated. Focused validation passed in single-file runs: native session 6 tests; capture 5; sender 5; stream manager 14; HTTP session 2; settings registry 18; settings helper native-provider case 1; insertion 3. Total 54. Settings registry generation reproduced unchanged snapshots; node --check passed on 4 changed server modules. No broad type-check/lint/build, deployment, restart, git/GitHub, dependency changes or backend/gateway changes. Preimages and README are under /opt/staging/OCH-051-streaming. Keep in-progress for coordinator serial validation and browser/phone acceptance. Not validated here: Windows Firefox hardware onset, full authenticated direct/relay/mobile app flow, 30/120-second native integration or real UI timing/theme screenshots. First-text timing remains backend/LID-dependent; audio before mic availability cannot be recovered; replay takes roughly recording duration and recovery remains mounted-memory only. Fresh swap approval is required after coordinator build.

### 2026-11-04 07:42 · oscar

Coordinator validation of native implementation: all54 focused tests rerun and passed; workspace type-check and lint passed, with existing unrelated HtmlRenderFrame exhaustive-deps warning. New provider factory plus stream manager connected to real native backend without altering live settings: 30 s and120 s varied English tests passed, first preview4.23/4.21 s, final tails0.25/0.64 s, opening copper-kettle phrase retained and120 s final fixture sentence retained. Short Swedish model=auto test passed. Build-only completed successfully into dist.new at08:36, live service stayed active. Isolated Chromium browser served staged static assets while live APIs stayed unchanged: delayed permission test now shows neither Listening nor Recording until real capture ready; old bundle showed Listening prematurely. Controlled socket UI fixture verified cumulative revisions replace earlier preview, existing draft stays separate and final inserts once. Desktop and touch/mobile emulation checked; no horizontal overflow or clipped overlay in actual mobile emulation. A simple desktop viewport shrink initially produced a narrow overlay, so the mobile test was corrected to a fresh touch/mobile context and asserts width>250 px. These UI fixtures do not prove authenticated native streaming over the public runtime or real relay/Firefox Windows; those remain post-swap/manual acceptance. Review found per-stream error/cancel active counter ownership bugs; a per-ID idempotent release correction is in progress, after which focused checks and build-only will be rerun. No swap or live speech-provider configuration change yet.

### 2026-11-04 07:42 · oscar

Follow-up after coordinator review: replaced the shared dictation client scalar active count with a Set of active dictation IDs. All release paths now delete only their own ID idempotently; server errors release before notifying listeners, including errors during recording without pending start/finish. Final frames release their own ID, and connection reset clears ownership. This fixes active-error/retry idle-close leakage and pre-existing pending-start/finish cancellation double-decrements without affecting concurrent recordings. Owning UI dictation docs updated. Added dictation-client.test.ts with real loopback WebSockets and production 30-second timers: error/retry/final becomes idle, pending-start and pending-finish cancellation preserve a concurrent survivor through repeated cancel and late error/ack/final, then close after that survivor finishes. Focused command bun test packages/ui/src/lib/dictation/dictation-client.test.ts passed 3 tests / 13 assertions in 155 seconds. No module mocks, transport injection, broad checks, build, restart or deployment. Immediate pre-edit snapshots are under /opt/staging/OCH-051-streaming/pre-accounting-fix; original preimages preserved. Coordinator owns rerunning checks/build on this final patch; ticket remains in-progress.

### 2026-11-04 07:53 · oscar

Coordinator validation 2026-11-04 08:55: ownership-accounting fix integrated. Fixed type-check (bun shim gains minimal serve/ServerWebSocket), shortened the client test via a constructor idleCloseDelayMs seam (default 30 s unchanged; file 155 s -> ~3 s), and cleared 3 new anti-slop findings. 49 dictation tests pass; bun run check:changed passes (only the pre-existing HtmlRenderFrame lint warning). Built into dist.new with skyfall-build-openchamber-ui --build at 08:53; live instance untouched. Waiting for oscar's go for the swap via skyfall-deploy-openchamber-detached; after the swap, set sttProvider=native-streaming (base URL http://localhost:8088/stt/v1 unchanged, model auto).

### 2026-11-04 08:26 · deploy supervisor (och-deploy-OCH-051-20261104-092300)

Detached swap done. Wrapper --swap exit 0 (09:23:15, dist.new built 08:53 now live, previous build kept as dist.prev). Nothing needed fixing, no rollback. Verified: openchamber-oscar active (openchamber-root stays inactive), http://127.0.0.1:3096/ 200, https://och.campbell.nu/ 200, /api/dictation/ws gives 101 with a logged-in session (401 without auth, which is the auth gate working). Then set sttProvider openai-compatible -> native-streaming in ~/.config/openchamber/settings.json (atomic rename, 0600, only that key changed; sttServerUrl http://localhost:8088/stt/v1 and sttModel auto unchanged). app-stream-probe.mjs passed: 30 s run first partial 4.25 s, 15 revisions, final 474 chars; 120 s run first partial 4.22 s, 60 revisions, final 1782 chars. Status unchanged; UI behavior (Listening state, overlay preview) still needs oscar's review on device.

### 2026-11-04 09:29 · oscar

oscar 2026-11-04: phone dictation with native streaming works well on device ('works just fine, really good'). Still open: Firefox on Windows check that the first words are kept; afterwards delete /opt/staging/OCH-051, /opt/staging/OCH-051-streaming and /opt/staging/OCH-051-validation-20261104.

### 2026-11-04 09:29 · oscar

Set status=review.

### 2026-11-04 09:31 · oscar

oscar 2026-11-04: tested on both the phone and Firefox on Windows, both work (first words kept). Scratch dirs /opt/staging/OCH-051, OCH-051-streaming and OCH-051-validation-20261104 deleted; rollback stays available as packages/web/dist.prev. Ready for oscar to close.

### 2026-11-19 12:38 · claude-code (Opus 5.5)

oscar 2026-11-19: moot. Phone and Firefox on Windows were confirmed working on 11-04; further dictation fixes continue in OCH-052 (Dictation keeps the draft visible and inserts at the cursor). Dropped on oscar's direct instruction, superseded_by OCH-052.

### 2026-11-19 12:38 · claude-code (Opus 5.5)

Set status=dropped; superseded_by=OCH-052; moved to done/.
