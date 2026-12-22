import plistlib
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from voiceflow_core.macos_startup import LABEL, set_login_startup, startup_arguments


class MacOSStartupTests(unittest.TestCase):
    def test_packaged_app_uses_launch_services_with_spaces_preserved(self):
        executable = Path("Applications") / "Voice Flow.app" / "Contents" / "MacOS" / "VoiceFlow"
        self.assertEqual(startup_arguments(str(executable), "unused.py", True),
                         ["/usr/bin/open", "-g", "-a", str(executable.resolve().parents[2])])

    def test_source_run_uses_interpreter_and_script(self):
        self.assertEqual(startup_arguments("python", "source tree/app.py", False),
                         [str(Path("python").resolve()), str(Path("source tree/app.py").resolve())])

    def test_enable_refresh_disable_only_manages_own_plist(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary) / "LaunchAgents"
            set_login_startup(True, "python", "app.py", launch_agents_dir=directory)
            path = directory / f"{LABEL}.plist"
            entry = plistlib.loads(path.read_bytes())
            self.assertEqual(entry["Label"], LABEL)
            self.assertTrue(entry["RunAtLoad"])
            self.assertEqual(entry["LimitLoadToSessionType"], "Aqua")
            self.assertNotIn("KeepAlive", entry)
            set_login_startup(True, "new-python", "moved/app.py", launch_agents_dir=directory)
            self.assertEqual(plistlib.loads(path.read_bytes())["ProgramArguments"],
                             startup_arguments("new-python", "moved/app.py", False))
            neighbor = directory / "unrelated.plist"
            neighbor.write_bytes(b"leave this alone")
            set_login_startup(False, "python", "app.py", launch_agents_dir=directory)
            set_login_startup(False, "python", "app.py", launch_agents_dir=directory)
            self.assertFalse(path.exists())
            self.assertEqual(neighbor.read_bytes(), b"leave this alone")

    def test_failed_refresh_preserves_existing_entry_and_cleans_temporary_file(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            set_login_startup(True, "python", "app.py", launch_agents_dir=directory)
            path = directory / f"{LABEL}.plist"
            before = path.read_bytes()
            with mock.patch("voiceflow_core.macos_startup.os.replace", side_effect=OSError("read only")):
                with self.assertRaises(OSError):
                    set_login_startup(True, "python", "moved/app.py", launch_agents_dir=directory)
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(list(directory.iterdir()), [path])


if __name__ == "__main__":
    unittest.main()
