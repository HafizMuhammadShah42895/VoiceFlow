import ast
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from unittest import mock

from voiceflow_core import linux_desktop as desktop


@unittest.skipUnless(sys.platform.startswith('linux'), 'Linux desktop integration')
class LinuxDesktopTests(unittest.TestCase):
    def prepare(self, root):
        source = root / 'source tree'
        (source / 'static/img').mkdir(parents=True)
        (source / 'static/img/logo_final.png').write_bytes(b'test icon')
        return source

    def test_source_launcher_uses_stable_identity_and_individually_quoted_paths(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = self.prepare(root)
            path = desktop.install_desktop_entry(str(source), data_home=root/'data',
                executable=str(root/'Python runtime/python'), script=str(source/'app.py'), frozen=False)
            text = path.read_text()
            self.assertEqual(path.name, 'voiceflow.desktop')
            self.assertIn('Name=VoiceFlow Desk\n', text)
            self.assertIn('StartupWMClass=VoiceFlow\n', text)
            self.assertIn(f'Exec="{root}/Python runtime/python" "{source}/app.py"\n', text)
            self.assertIn('Icon=', text)
            self.assertEqual((root/'data/icons/voiceflow.png').read_bytes(), b'test icon')

    def test_migrates_owned_duplicate_but_preserves_unrelated_launchers(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = self.prepare(root)
            apps = root/'data/applications'; apps.mkdir(parents=True)
            old = apps/'VoiceFlow.desktop'
            old.write_text('[Desktop Entry]\nName=VoiceFlow\nExec="python" "source/app.py"\n')
            neighbor = apps/'another.desktop'; neighbor.write_text('do not touch')
            desktop.install_desktop_entry(str(source), data_home=root/'data', executable='/tmp/VoiceFlow', frozen=True)
            self.assertFalse(old.exists())
            self.assertTrue((apps/'VoiceFlow.desktop.disabled').exists())
            self.assertEqual(neighbor.read_text(), 'do not touch')
            self.assertNotIn('app.py', (apps/'voiceflow.desktop').read_text())

    def test_leaves_debian_owned_entry_and_unrelated_file_alone(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            system = root/'system'; system.mkdir()
            entry = system/'voiceflow.desktop'; entry.write_text('package-owned')
            result = desktop.install_desktop_entry(str(root), data_home=root/'data', executable='/opt/voiceflow/VoiceFlow', frozen=True, system_apps=system)
            self.assertEqual(result, entry)
            self.assertFalse((root/'data').exists())
            (root/'data/applications').mkdir(parents=True)
            other = root/'data/applications/voiceflow.desktop'
            other.write_text('[Desktop Entry]\nName=Another app\nExec=another\n')
            with self.assertRaises(ValueError):
                desktop.install_desktop_entry(str(root), data_home=root/'data', executable='/tmp/VoiceFlow', frozen=True)
            self.assertIn('Another app', other.read_text())

    def test_debian_upgrade_retires_old_launchers_and_preserves_pins_and_backups(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            system = root/'system'; system.mkdir()
            package_entry = system/'voiceflow.desktop'
            package_entry.write_text('package-owned')
            apps = root/'data/applications'; apps.mkdir(parents=True)
            old_text = '[Desktop Entry]\nName=VoiceFlow\nExec="/old/VoiceFlow_Linux (1)"\n'
            legacy = apps/'VoiceFlow.desktop'; legacy.write_text(old_text)
            canonical = apps/'voiceflow.desktop'
            canonical.write_text(desktop.desktop_entry_content(['/old/VoiceFlow'], '/old/icon.png'))
            backup = apps/'VoiceFlow.desktop.disabled'; backup.write_text('earlier backup')
            neighbor = apps/'another.desktop'; neighbor.write_text('do not touch')
            with mock.patch.dict(desktop.os.environ, {'XDG_DATA_HOME': str(root/'data')}), \
                    mock.patch.object(desktop, 'migrate_gnome_favorite') as migrate:
                result = desktop.install_desktop_entry(str(root), executable='/opt/voiceflow/VoiceFlow',
                                                       frozen=True, system_apps=system)
            self.assertEqual(result, package_entry)
            self.assertEqual(package_entry.read_text(), 'package-owned')
            self.assertFalse(legacy.exists())
            self.assertFalse(canonical.exists())
            self.assertEqual((apps/'VoiceFlow.desktop.1.disabled').read_text(), old_text)
            self.assertEqual(backup.read_text(), 'earlier backup')
            self.assertTrue((apps/'voiceflow.desktop.disabled').exists())
            self.assertEqual(neighbor.read_text(), 'do not touch')
            migrate.assert_called_once_with()

    def test_debian_upgrade_does_not_retire_an_unrelated_user_launcher(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            system = root/'system'; system.mkdir()
            (system/'voiceflow.desktop').write_text('package-owned')
            apps = root/'data/applications'; apps.mkdir(parents=True)
            unrelated = apps/'voiceflow.desktop'
            unrelated.write_text('[Desktop Entry]\nName=Another app\nExec=another\n')
            with self.assertRaises(ValueError):
                desktop.install_desktop_entry(str(root), data_home=root/'data',
                    executable='/opt/voiceflow/VoiceFlow', frozen=True, system_apps=system)
            self.assertIn('Another app', unrelated.read_text())
            self.assertFalse((apps/'voiceflow.desktop.disabled').exists())

    def test_exec_rejects_newlines_and_escapes_literal_field_codes(self):
        with self.assertRaises(ValueError):
            desktop.desktop_entry_content(['/path\nInjected=true'], 'voiceflow')
        self.assertIn('100%%', desktop.desktop_entry_content(['/path/100%/VoiceFlow'], 'voiceflow'))
        metadata = runpy.run_path(str(Path(desktop.__file__)))
        self.assertIn('StartupWMClass=VoiceFlow', metadata['desktop_entry_content'](['/opt/voiceflow/VoiceFlow'], 'voiceflow'))

    def test_failed_refresh_keeps_existing_launcher_and_cleans_temporary_files(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = self.prepare(root)
            entry = desktop.install_desktop_entry(str(source), data_home=root/'data', executable='/tmp/VoiceFlow', frozen=True)
            before = entry.read_bytes()
            with mock.patch.object(desktop.os, 'replace', side_effect=OSError('read only')):
                with self.assertRaises(OSError):
                    desktop.install_desktop_entry(str(source), data_home=root/'data', executable='/tmp/VoiceFlow', frozen=True)
            self.assertEqual(entry.read_bytes(), before)
            self.assertEqual(list(entry.parent.glob('.voiceflow-*')), [])

    def test_migrates_existing_gnome_pin_without_reordering_other_favorites(self):
        result = mock.Mock(stdout="['terminal.desktop', 'VoiceFlow.desktop', 'browser.desktop', 'voiceflow.desktop']")
        with mock.patch.dict(desktop.os.environ, {'XDG_CURRENT_DESKTOP':'ubuntu:GNOME'}), mock.patch.object(desktop.subprocess, 'run', return_value=result) as run:
            desktop.migrate_gnome_favorite()
        favorite_list = ast.literal_eval(run.call_args_list[-1].args[0][-1])
        self.assertEqual(favorite_list, ['terminal.desktop','voiceflow.desktop','browser.desktop'])


if __name__ == '__main__':
    unittest.main()
