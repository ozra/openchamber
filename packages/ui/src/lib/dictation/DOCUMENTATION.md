# Dictation capture and streaming

## Ownership

This module captures PCM audio, connects through the shared runtime socket and
sends ordered chunks. `hooks/useDictation.ts` owns recording and recovery state.
The server owns provider-specific segmentation and transcription. Composer presentation lives in
`components/dictation/ComposerDictation.tsx`.

## Invariants

- Concurrent start requests share the pending start. Initial socket readiness
  must not create a second stream while the original start awaits connection.
- Audio remains buffered through failure and explicit retry. Successful insertion,
  discard or cancellation clears it. Recovery lasts for the mounted recording.
- A disconnect wakes pending drain waits so confirmation can report failure.
- The shared client owns active recordings by dictation ID. Every terminal path
  releases only that ID, idempotently, before error listeners run. Cancellation,
  repeated errors and late frames cannot release another recording or prevent
  idle socket closure after all recordings finish.
- Live text is a read-only overlay preview, including revisable native partials.
  Only final acceptance or explicit salvage calls the transcript insertion
  callback, once.
- Web, desktop, hosted mobile and Capacitor use the shared runtime socket.
  VS Code has no dictation backend and keeps its controls unavailable.
- Starting ends only after microphone permission, successful context resume and
  a nonempty callback from a live, unmuted track in the running audio graph. The
  first callback's PCM is retained before start resolves. Timer and waveform
  start after readiness.
- Cancel/unmount retires pending permission and resume operations by graph
  identity. A late permission stream is stopped; an obsolete start cannot
  publish recording state or accept text after cancel.
- Provider options are captured for the recording and retained through replay.
  Native retry sends chunks at their audio duration with a 210-second upload
  deadline. It does not burst the retained recording or retry automatically.
- Final text is authoritative even when empty. Provisional salvage requires
  acceptance. Inline notes/todo failures also retain recovery until an explicit
  retry, insert or discard; they never auto-insert provisional text.

## Decisions

### Why previews replace cumulative text

HTTP/local completed segments and native provisional revisions use the same
read-only overlay. Replacing that text preserves draft edits and lets native
corrections, finalization and replay use one eventual insertion path.

### Why explicit recovery retains the whole recording

The server cannot resume a lost session by acknowledgement. Retry replays the
retained audio into a new stream. The preview remains separate from the draft,
so replay never duplicates previously previewed text in the draft.

### Why readiness waits for samples

Permission and AudioContext startup can take seconds on Windows Firefox. A
connected graph alone does not prove callbacks have begun. The Starting state
waits for the first running callback, retains those samples and then invites
speech. Audio before permission or microphone hardware availability cannot be
recovered. Upstream connection waits buffer captured PCM locally.
