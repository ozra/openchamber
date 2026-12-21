"""Exercise the Linux helper as an ordinary user against disposable fixtures."""

import os
import runpy
import tempfile
import unittest
from pathlib import Path

helper = runpy.run_path(str(Path(__file__).with_name("openchamber-edit-file.py")))
Refused = helper["Refused"]


def edit(request):
    return helper["edit"](request, lambda: True)


class PrivilegedFileTest(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        directory = Path(root.name).resolve()
        self.target = directory / "example.md"
        self.target.write_bytes(b"before\n")
        self.target.chmod(0o640)
        self.request = dict(protocol=2, privileged=True, binding=os.urandom(32).hex(),
                            directory=str(directory), path="example.md",
                            target=str(self.target), outside=False)

    def test_confirm_each_save_and_preserve_mode(self):
        opened = edit(self.request)
        save = dict(self.request, text="after ✓\r\n", version=opened["version"], confirmedOutside=False)
        with self.assertRaisesRegex(Refused, "confirmation-required"):
            edit(save)
        self.assertEqual(self.target.read_bytes(), b"before\n")
        save["confirmedPrivileged"] = True
        written = edit(save)
        self.assertEqual(self.target.read_bytes(), save["text"].encode())
        self.assertEqual(self.target.stat().st_mode & 0o777, 0o640)
        self.assertEqual(edit(self.request), written)
        with self.assertRaisesRegex(Refused, "conflict"):
            edit(save)

    def test_outside_and_session_binding(self):
        work = self.target.parent / "work"
        work.mkdir()
        request = dict(self.request, directory=str(work), path="../example.md", outside=True)
        save = dict(request, text="changed", version=edit(request)["version"], confirmedPrivileged=True)
        with self.assertRaisesRegex(Refused, "confirmation-required"):
            edit(save)
        with self.assertRaisesRegex(Refused, "conflict"):
            edit(dict(save, confirmedOutside=True, binding=os.urandom(32).hex()))
        self.assertEqual(self.target.read_bytes(), b"before\n")
        edit(dict(save, confirmedOutside=True))
        self.assertEqual(self.target.read_bytes(), b"changed")

    def test_reject_replacement_and_links(self):
        save = dict(self.request, text="changed", version=edit(self.request)["version"],
                    confirmedPrivileged=True, confirmedOutside=False)
        original = self.target.with_suffix(".old")
        self.target.rename(original)
        self.target.write_bytes(original.read_bytes())
        with self.assertRaisesRegex(Refused, "conflict"):
            edit(save)
        self.target.unlink()
        self.target.symlink_to(original)
        with self.assertRaises(Refused):
            edit(save)
        self.target.unlink()
        self.target.hardlink_to(original)
        with self.assertRaises(Refused):
            edit(self.request)
        self.assertEqual(original.read_bytes(), b"before\n")

    def test_refuse_commit_after_server_change(self):
        save = dict(self.request, text="changed", version=edit(self.request)["version"],
                    confirmedPrivileged=True, confirmedOutside=False)
        with self.assertRaisesRegex(Refused, "conflict"):
            helper["edit"](save, lambda: False)
        self.assertEqual(self.target.read_bytes(), b"before\n")
        self.assertEqual(list(self.target.parent.iterdir()), [self.target])

    def test_refuse_inherited_acl_before_writing(self):
        # A named user in the default ACL would gain access on chmod(0640).
        import shutil
        import subprocess
        if not shutil.which("setfacl"):
            self.skipTest("setfacl not installed")
        subprocess.run(["setfacl", "-m", "d:u:65534:r", self.target.parent], check=True)
        save = dict(self.request, text="changed", version=edit(self.request)["version"],
                    confirmedPrivileged=True, confirmedOutside=False)
        with self.assertRaisesRegex(Refused, "unsupported"):
            edit(save)
        self.assertEqual(self.target.read_bytes(), b"before\n")

    def test_refuse_non_text_and_special_files(self):
        for data in (b"\xff", b"a\0b", b"x" * (1024 * 1024 + 1)):
            self.target.write_bytes(data)
            with self.assertRaises((Refused, UnicodeError)):
                edit(self.request)
        self.target.unlink()
        os.mkfifo(self.target)
        with self.assertRaises(Refused):
            edit(self.request)


if __name__ == "__main__":
    unittest.main()
