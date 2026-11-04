# Dictation module

Server-authoritative speech-to-text for the chat composer, plus local
text-to-speech. The client streams 16 kHz mono PCM16 chunks (base64) over a
WebSocket while the user speaks. Local and OpenAI HTTP providers buffer and
transcribe each committed segment. The explicit native streaming provider sends
continuous PCM and relays cumulative provisional revisions.

Parakeet is an offline model
trained on whole utterances, so re-decoding the growing buffer to animate a
live transcript costs O(n^2) work for a result the final decode replaces. The
composer previews completed segments while recording and finalizing. It inserts
the full transcript only on acceptance, preserving the underlying draft.

Local TTS (Kokoro and Piper/VITS via sherpa-onnx OfflineTts) runs in the same
worker process and is exposed as `POST /api/dictation/tts/speak` (JSON
`{text, speakerId?, speed?, model?, language?, languageSample?}` → WAV bytes; 503 with
`reasonCode` while the model is downloading). TTS models live in the same
catalog/downloader as STT models (`local/model-catalog.js`
`LOCAL_TTS_MODEL_CATALOG`) and are managed by the same status/download/delete
routes.

Each TTS catalog entry declares the `languages` it speaks. With
`language: 'auto'` the service detects the language of `languageSample` — the
whole message the chunk belongs to, sent by the client with every chunk — or
of `text` when no sample is given
(`../tts/language-detect.js`, script plus function-word scoring, no
dependencies) and keeps the caller's model when it speaks that language;
otherwise it switches to the catalog model for the language, downloading it on
first use like any other model, and starts from that model's default speaker
(`defaultSpeakerByLanguage`) instead of the caller's speaker id. A language no
catalog model covers keeps the caller's model, so text is always spoken. The
response carries `X-Speech-Model` and `X-Speech-Language`.

## Ownership

- `runtime.js` — registers `GET /api/dictation/status`,
  `POST /api/dictation/models/:modelId/download`, and the
  `/api/dictation/ws` WebSocket endpoint (auth-gated the same way as the
  terminal WS: UI session token or `oc_url_token`, plus origin check).
  Created from the startup pipeline (`startup-pipeline-runtime.js`) before
  the generic OpenCode proxy so routes are not shadowed.
- `stream-manager.js` — `DictationStreamManager`, one per WS connection.
  Chunk reordering by `seq` + ack, resampling to the provider rate, segment
  splitting inside pauses, silence suppression by PCM peak, partial-transcript
  concatenation, adaptive finalization timeout.
- `service.js` — provider resolution and readiness. Providers:
  - `local` (default): sherpa-onnx Parakeet TDT in a forked worker process.
    Models auto-download in the background on first use; while missing, the
    stream fails with `reasonCode: 'model_download_in_progress'` and the
    status route reports per-model install/download state.
  - `openai-compatible`: buffered per-segment transcription against any
    OpenAI-compatible `/v1/audio/transcriptions` endpoint
    (`openai-compatible-session.js`, reuses `../tts/stt.js`). `connect()`
    runs the same URL check as every transcription
    (`normalizeCustomOpenAIBaseURL`), so a refused host — any remote one in
    enterprise mode — fails before the user dictates.
  - `native-streaming`: `native-streaming-session.js` connects to the configured
    HTTP base URL plus `/stt/stream`, converting HTTP(S) to WS(S). The backend
    must implement start/ready, binary PCM, cumulative transcript revisions and
    end/done. Provider selection is explicit; model names and hosts never select
    a transport. The same custom URL guard applies before dialing, redirects are
    refused, and only the optional STT key is sent in the Authorization header.
    The server's OpenAI environment credential is never used.
- `local/` — worker process + client (IPC, idle shutdown TTL), sherpa
  recognizer engine and segment session (one decode per committed segment),
  model catalog and downloader. The native `sherpa-onnx-node` addon is only
  ever loaded inside the worker process.
- `audio.js` — PCM16 helpers: format parsing, peak, per-frame RMS, WAV
  wrapping, streaming linear resampler.

## WebSocket protocol (JSON text frames)

Client → server: `start {dictationId, format, options}`,
`chunk {dictationId, seq, audio}`, `finish {dictationId, finalSeq}`,
`cancel {dictationId}`, `ping`.

Server → client: `ready`, `ack {ackSeq}`, `partial {text}`,
`finish_accepted {timeoutMs}`, `final {text}`,
`error {error, retryable, reasonCode?}`, `pong`.

`options` in `start` carries the client-selected provider config:
`{ provider: 'local' | 'openai-compatible' | 'native-streaming', language?, localModel?,
openaiCompatible?: { baseUrl, model, apiKey } }`.

Native streaming reuses the configured base URL, model, language and STT key.
`model: 'auto', language: 'auto'` requests backend English/Swedish routing.
Unsupported-language and busy errors remain visible; no English fallback runs.
The browser still uses `/api/dictation/ws` through runtime transport, including
relay URL-token authentication and the existing server origin gate. No new
browser socket path or LAN connection is introduced. VS Code remains unsupported.

## Continuous streaming

Sessions declaring `transport: 'continuous'` bypass pause splitting, silence
suppression and segment commits during capture. Cumulative text replaces one
logical segment. Increasing revisions replace provisional text; stale or repeated
revisions are ignored. A backend `transcript.final` marks a rolling window and
still remains provisional here. Only `done` after end supplies final text.

Frames contain at most 1 second of 16 kHz mono PCM16. The native adapter paces
queued frames by their audio duration, bounds the queued/socket backlog to 24
seconds and total audio to 180 seconds, and drains before sending end. The client
also paces retained replay, keeping normal 30–120 second recovery below that
backlog. Failure closes the upstream session and leaves client-owned audio/text
available for explicit retry or salvage. There is no native retry loop.

## Segmentation

A dictation is one segment unless it runs long. Past `segmentMinSeconds`
(15 s) the manager cuts inside the first pause it finds, so cuts land between
words; `segmentMaxSeconds` (25 s) is a hard cap for speech with no pause in it.

Pauses are found inside each ~1 s client chunk, not at chunk boundaries: the
chunk is scored in 50 ms RMS frames; a frame is quiet when it is close to the
stream's noise floor (the quietest frame in the last ~10 s, so a fan or a
boosted mic does not hide every pause and a silent first second from a gated
mic is soon forgotten) and well below its loudest frame (so soft speech does
not pass for a pause), a pause is a quiet run of at least 200 ms, and the cut
goes into the middle of that run — a pause that straddles two chunks still
counts, cut at the chunk boundary when its middle already went by. At the
hard cap the cut goes into the quietest frame of the chunk that crosses it.
Bytes before the cut end the committed segment, bytes after it start the next
one; the client's `seq` and ack are untouched because the whole chunk is
consumed either way.

The bounds exist because Parakeet is a full-attention conformer: decode cost
and peak memory grow quadratically with segment length. Measured on Parakeet
v3 int8 with 2 threads: 15 s ≈ 0.6 s, 60 s ≈ 2.9 s / 1.17 GB, 90 s ≈ 4.9 s /
1.60 GB, and a single ~165 s+ segment aborts the worker (native `onnxruntime`
`SIGTRAP` in `BFCArena::Extend`). Short segments keep a long dictation far from
that cliff: 24 × 25 s stayed flat at ~1.17 GB. Committed segments decode while
the user is still speaking, so only the tail is left to transcribe on stop.

## Invariants

- Never load `sherpa-onnx-node` in the main server process.
- Local and HTTP transcription happen on commit only. Their partial messages
  concatenate completed segments. Native partial messages replace the cumulative
  provisional transcript and remain separate from the draft until accepted.
- OpenAI-compatible sessions serialize segment transcription requests.
  Closing a session suppresses queued work and
  late responses; an already-started HTTP request can still finish.
- The stream manager acks only the highest contiguous seq; the client is
  expected to retain unacked segments for retry/replay.
- Local/HTTP silence-only segments (peak < 300) are cleared, never committed, so
  Whisper-style providers do not hallucinate on silence.
- Model files live under `~/.config/openchamber/speech-models`.

## Decisions

### Why native streaming has an explicit continuous contract

Offline segmentation delays text by 15–25 seconds and breaks the native
backend's rolling decode and language-detection context. Native sessions retain
one continuous logical transcript and let the backend own its rolling windows.

### Why native replay is paced at both ends

Retained 120-second audio sent in a burst exceeds the backend's 24-second
backlog. Client pacing bounds replay traffic; server pacing also handles frames
that a relay delivers together. Retry starts a new session and takes roughly the
recording duration. Overflow and disconnect fail visibly with retained recovery.

### Why compatible segment requests run serially

Replay can commit several segments immediately. Single-flight STT endpoints
reject concurrent requests with 429, and SDK retries can still overlap when
each segment starts its own request. The session queues commits in order using
the existing SDK policy, with no additional retry loop.
