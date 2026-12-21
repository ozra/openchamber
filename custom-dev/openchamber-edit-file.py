#!/usr/bin/python3 -IS
"""One Linux editor request on stdin. Install outside the checkout, owned by root."""

import fcntl
import hashlib
import hmac
import json
import os
import secrets
import stat
import sys
import unicodedata
from contextlib import ExitStack

LIMIT = 1024 * 1024


class Refused(Exception):
    pass


def require(condition, reason="denied"):
    if not condition:
        raise Refused(reason)


def parent_fd(stack, directory):
    flags = os.O_PATH | os.O_DIRECTORY | os.O_NOFOLLOW
    parent = os.open("/", flags)
    stack.callback(os.close, parent)
    for name in directory.split("/")[1:]:
        if name:
            parent = os.open(name, flags, dir_fd=parent)
            stack.callback(os.close, parent)
    return parent


def identity(info):
    return (info.st_dev, info.st_ino, info.st_ctime_ns, info.st_mtime_ns, info.st_size)


def check_current(target, parent, name, info):
    # A renamed parent or replaced leaf must invalidate the open snapshot.
    require(os.readlink(f"/proc/self/fd/{parent}") == os.path.dirname(target), "conflict")
    current = os.stat(name, dir_fd=parent, follow_symlinks=False)
    require(identity(current) == identity(info), "conflict")


def replace(target, parent, name, info, data, authorize):
    temp = ".openchamber-" + secrets.token_hex(16)
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600, dir_fd=parent)
    committed = False
    try:
        with os.fdopen(fd, "wb") as staged:
            # A directory default ACL can grant new readers when chmod widens its mask.
            require(not os.listxattr(fd), "unsupported")
            staged.write(data)
            staged.flush()
            os.fchown(fd, info.st_uid, info.st_gid)
            os.fchmod(fd, stat.S_IMODE(info.st_mode))
            os.fsync(fd)
            require(authorize(), "conflict")
            check_current(target, parent, name, info)
            new = os.fstat(fd)
            require(new.st_nlink == 1 and os.path.samestat(
                new, os.stat(temp, dir_fd=parent, follow_symlinks=False)), "conflict")
            os.replace(temp, name, src_dir_fd=parent, dst_dir_fd=parent)
            committed = True
            return os.fstat(fd)
    finally:
        if not committed:
            os.unlink(temp, dir_fd=parent)


def edit(request, authorize):
    require(request["protocol"] == 2 and request["privileged"] is True)
    directory, target = request["directory"], request["target"]
    require(directory.startswith("/") and target.startswith("/") and not target.startswith("//"))
    require(os.path.normpath(os.path.join(directory, request["path"])) == target)
    require(not any(unicodedata.category(c) in ("Cc", "Cf") for c in target))
    require(target.split("/")[1] not in ("proc", "sys", "dev", "spaces"))
    require(target != "/usr/local/libexec/openchamber-edit-file")
    outside = os.path.commonpath([directory, target]) != directory
    require(request["outside"] is outside)
    saving = "text" in request
    if saving:
        require(request.get("confirmedPrivileged") is True
                and request.get("confirmedOutside") is outside, "confirmation-required")

    # The server provides a private session binding, never a browser-supplied key.
    key = bytes.fromhex(request["binding"])
    require(len(key) == 32)

    def version(info, data):
        context = json.dumps([directory, target, identity(info)]).encode()
        return hmac.digest(key, context + b"\0" + data, hashlib.sha256).hex()

    with ExitStack() as stack:
        folder, name = os.path.split(target)
        parent = parent_fd(stack, folder)
        # Inspect the pinned inode before opening it for I/O, even for device paths.
        pin = os.open(name, os.O_PATH | os.O_NOFOLLOW, dir_fd=parent)
        stack.callback(os.close, pin)
        info = os.fstat(pin)
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                and not info.st_mode & 0o7000 and info.st_size <= LIMIT, "unsupported")
        source = stack.enter_context(open(f"/proc/self/fd/{pin}", "rb"))
        fcntl.flock(source, (fcntl.LOCK_EX if saving else fcntl.LOCK_SH) | fcntl.LOCK_NB)
        data = source.read(LIMIT + 1)
        require(len(data) == info.st_size and b"\0" not in data, "unsupported")
        text = data.decode("utf-8")
        check_current(target, parent, name, info)
        if saving:
            require(hmac.compare_digest(request["version"], version(info, data)), "conflict")
            text = request["text"]
            data = text.encode("utf-8")
            require(len(data) <= LIMIT and b"\0" not in data, "unsupported")
            # Atomic replacement must not strip an ACL, capability or security label.
            require(not os.listxattr(source.fileno()), "unsupported")
            info = replace(target, parent, name, info, data, authorize)
        return dict(path=target, outside=outside, privileged=True, text=text, version=version(info, data))


def authorize_commit():
    # One byte signals readiness. Only the server can release the staged write.
    sys.stdout.buffer.write(b"?")
    sys.stdout.buffer.flush()
    return sys.stdin.buffer.readline(8) == b"commit\n"


if __name__ == "__main__":
    try:
        require(len(sys.argv) == 1 and os.geteuid() == 0)
        raw = sys.stdin.buffer.readline(7 * LIMIT + 1)
        require(len(raw) <= 7 * LIMIT, "unsupported")
        result = edit(json.loads(raw), authorize_commit)
    except Refused as error:
        result = {"error": str(error)}
    except BlockingIOError:
        result = {"error": "conflict"}
    except OSError:
        result = {"error": "denied"}
    except (ValueError, KeyError, TypeError, AttributeError):
        result = {"error": "unsupported"}
    print(json.dumps(result, ensure_ascii=False))
