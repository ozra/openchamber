# Instruction viewer

The managed child and the locally discovered shared OpenCode service can
provide history. An explicitly configured external endpoint cannot, even on
loopback. For a managed child use the launch environment. For a shared service
the API does not expose its database path. Resolve the host's candidate using
OpenCode's XDG and OPENCODE_DB rules and check the session ID, directory,
project, creation and update times against the live session before reading history or
authorizing a file reference. A service using a different database needs the
same path configured on the host. A change of local endpoint during a read
invalidates the result. The endpoint verifies the session ID against the active
server, and rejects isolated and workspace sessions. A password-free UI cookie
alone doesn't establish identity. The endpoint requires authentication, the
profile switch, and a local instance; responses must never be cached.

OpenCode stores the current epoch's baseline in `instruction_state.initial_values`.
Read its referenced blobs in one read-only transaction. Check their canonical
hashes and render only supported shapes in OpenCode's source order. The JSON
object's own key order can change when updates are folded into a new epoch.
Verify renderers against OpenCode's `SessionContext`, `InstructionEntry` and
per-source `instructions.ts` on upgrades. Accept compatible catalog shapes
independently of the release number. Keep secret names protected. The separate provider/agent system
prompt is not a stored baseline source. No prompt hook or request log is required.

In the same transaction, `session_message` identifies the first conversation
record and the ordered, completed compaction IDs. The manifest after compaction
is valid only when `epoch_start` follows that compaction's sequence. A stale
manifest cannot be moved to a new boundary. Earlier manifests have no durable
session association in this schema: standalone blobs are not historical
evidence. The reader does not store a second copy of session content.

With `agent`, `provider` and `model` query parameters the same endpoint reads
only the current selection, using the authorized session directory. This read
is separate so a selection change doesn't re-read the database and an SDK
failure can't hide the recorded baseline. Never return the catalog, agent
configuration or request headers. For supported 2.x servers use the newest
bundled template revision no newer than the running version, currently 2.4.2
or 2.6.3. Show the template revision because the running server's prompt may
have changed. On upgrades verify `plugin/optimize.ts`
(alias precedence, Anthropic append and model name), `tool/model-policy.ts`
and `session/system-prompt.ts` against the same release. Agent `system`
overrides take precedence. Tool guidance uses model policy and broad agent
denials; session permissions and plugin transforms can change the final request.

OpenCode runs its optimize plugins in order, so Trinity can override earlier
rules. In 2.6.3 only the parallel tool instruction changed for `system`, `gpt`,
`gpt-6.2` and `gpt-astra`. Those templates reuse the 2.4.2 text with that
instruction replaced.

Prefer an unavailable or partial result to failing chat. Return no raw blobs,
database errors, or protected bodies. Sensitive-text detection is only a
precaution; it cannot identify every secret. The authenticated viewer is meant
for trusted users. The UI applies the same precaution to recorded changes and
nested file loads, which come through the normal session history.
