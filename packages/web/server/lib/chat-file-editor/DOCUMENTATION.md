# Chat file editor

Only a signed-in browser or the trusted local desktop window for a verified local OpenCode instance may POST
`/api/chat-file-editor/:sessionID/open` or `/save`. The normal API gate still
applies. Reject guest, space, tunnel, enterprise, anonymous and paired client
requests. The desktop window must present the host-issued loopback token
and can only edit ordinary files. Check the persisted opt-ins and the current session on both actions.
The viewer switch only affects display, not permission to edit.

Vite keeps the browser's Origin but rewrites Host to the API port. The local
development exception requires a recognized origin and `Sec-Fetch-Site: same-origin`.

SQLite searches serialized JSON, so the query escapes each candidate path.
Only a match in the decoded message can establish a recorded reference.

The read-only database lookup checks a named source or a recorded reference.
A mention can be model-generated; it is not proof of trust. Never prefetch,
open or save from a rendered link without a user action. No new tool is exposed.
Open returns a live UTF-8 snapshot, not historical text. Regular files are
limited to 1 MiB and one link. The opaque version binds the verified service,
browser session, chat, directory, request, resolved path, file identity, change
and modification times and contents. The host supplies a stable environment
object per service. A new object invalidates drafts without serializing any
environment values. Reopen after a restart or service switch.

Outside saves additionally need `confirmedOutside: true`. Other programs do
not participate in locking.

POSIX requires ownership, O_NOFOLLOW and a writable directory. Preserve owner,
group and rwx bits. Stage and sync the new bytes in the same directory. Check
both file identities and the active service before atomic rename. POSIX saves
do not copy extended attributes or explicit ACLs.

Windows accepts drive-qualified and relative paths with either slash. Reject
UNC, devices, stream paths, junctions, symbolic links and canonical spelling
changes except drive letter case. Windows directories can be case-sensitive,
and Win32 can strip trailing dots or spaces from a name. Elevation is unavailable.

### Why Windows saves use the open handle

A temporary file could expose private bytes through the directory's inherited
permissions. Writing through the validated read/write handle preserves the
file's identity, access rules and alternate streams. Recheck the target and
original bytes before writing. After sync, close the writer so Windows can
finalize timestamps. Verify the saved bytes and identity before issuing a version.

Windows saves are non-atomic. Other programs can see intermediate bytes or
write between checks. On write or sync failure, restore the in-memory original
only when the handle still identifies the same single-link file and its bytes
match the attempted write. Even without a byte count, a failed write can leave
a prefix of the new bytes followed by the original suffix. A competing edit, process crash or failed recovery
can leave a partial save. Reopen and inspect the file before retrying.

Elevation is a separate, optional host integration, never a fallback. Only a
root-owned, administrator-provisioned `/usr/local/libexec/openchamber-edit-file`
under protected directories may be called via non-interactive sudo. Nothing
installs it or alters sudo policy. Without it, `privileged-unavailable` is
expected. Never substitute a shell, generic writer, or checkout script.

### Why sudo controls elevation

The administrator installs a reviewed copy of `custom-dev/openchamber-edit-file.py`
at the fixed path above, owned by root with mode 0700. It uses system Python 3
on Linux. The service must already be allowed to run it via `sudo -n`. This is
root-equivalent access for the signed-in browser: a chat reference can come
from an untrusted message. There is no second path allowlist. Do not grant
sudo for this helper to an account that should not have that authority.

Protocol 2 sends one JSON line on stdin, with the verified session binding,
directory, absolute target and outside flag. Each privileged save requires
`confirmedPrivileged: true` and a matching `confirmedOutside`. The helper walks
the target without following links, including parents the service cannot enter.
It rejects special files, multiple links, special mode bits, virtual system
paths, space paths and its own executable. It locks the pinned file, verifies
the version and stages an atomic replacement. Before committing it sends `?`
on stdout and requires `commit` on its own line from the still-active server
before the final identity check and rename.
EOF or a service change cancels the write. Saves refuse extended attributes
instead of losing security metadata. The response is
`{path,text,version,privileged:true,outside}` or `{error}`. Never log the payload.
