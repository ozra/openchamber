# Chat file editor

Only the signed-in browser for the managed local OpenCode instance may POST
`/api/chat-file-editor/:sessionID/open` or `/save`. The normal API gate still
applies. Reject guest, space, tunnel, enterprise, anonymous and token-only
requests. Check the persisted opt-ins and the current session on both actions.
The viewer switch only affects display, not permission to edit.

The read-only database lookup checks a named source or a recorded reference.
A mention can be model-generated; it is not proof of trust. Never prefetch,
open or save from a rendered link without a user action. No new tool is exposed.
Open returns a live UTF-8 snapshot, not historical text. Regular files are
limited to 1 MiB, one link, and a system with O_NOFOLLOW. The opaque version
binds browser session, chat, directory, request, resolved path, inode, change
time and contents. Reopen after a restart. Outside saves additionally need
`confirmedOutside: true`. Stage the new bytes in the same directory, preserve
owner, group and rwx bits, sync and recheck before atomic rename. Regular
editing requires ownership and a writable directory. Extended attributes and
ACLs are not copied; unrelated programs do not participate in locking.

Elevation is a separate, optional host integration, never a fallback. Only a
root-owned, administrator-provisioned `/usr/local/libexec/openchamber-edit-file`
under protected directories may be called via non-interactive sudo. Nothing
installs it or alters sudo policy. Without it, `privileged-unavailable` is
expected. Never substitute a shell, generic writer, or checkout script.
The helper must independently allowlist eligible targets, resolve and pin
them, validate outside confirmation, issue and revalidate versions bound to
the supplied binding and file identity, and reject stale edits. It receives
one JSON document on stdin (edit request plus binding, directory, target,
outside); stdout returns `{path,text,version,privileged:true,outside}` or
`{error}`. Do not log request content.
