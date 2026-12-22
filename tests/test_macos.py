"""Mock macOS integrations without touching the host desktop or permissions."""
import os
import sys
import types
import unittest
from unittest import mock

from voiceflow_core import app_context, clipboard, macos_overlay, overlay, tray


def mac_app(bundle, name, pid=123, policy=0):
    app = mock.Mock()
    app.bundleIdentifier.return_value = bundle
    app.localizedName.return_value = name
    app.processIdentifier.return_value = pid
    app.activationPolicy.return_value = policy
    return app


class MacIntegrationTests(unittest.TestCase):
    def test_mac_foreground_app_enables_profiles_and_literal_terminal_rules(self):
        cocoa = mock.Mock()
        cocoa.NSWorkspace.sharedWorkspace.return_value.frontmostApplication.return_value = mac_app('com.apple.Terminal', 'Terminal')
        with mock.patch.dict(sys.modules, {'AppKit': cocoa}), mock.patch.object(app_context.sys, 'platform', 'darwin'):
            context = app_context.get_foreground_app_context()
            self.assertEqual(context.process_name, 'com.apple.terminal')
            self.assertEqual(context.category, 'terminal')
            self.assertIn('Preserve commands', context.instruction)
            self.assertFalse(context.allows_selection_capture)

    def test_mac_open_apps_excludes_self_and_background_helpers(self):
        cocoa = mock.Mock(NSApplicationActivationPolicyRegular=0)
        cocoa.NSWorkspace.sharedWorkspace.return_value.runningApplications.return_value = [
            mac_app('com.apple.TextEdit', 'TextEdit'),
            mac_app('voiceflow', 'VoiceFlow', pid=os.getpid()),
            mac_app('helper', 'Helper', policy=1),
            mac_app('com.apple.TextEdit', 'TextEdit'),
        ]
        with mock.patch.dict(sys.modules, {'AppKit': cocoa}), mock.patch.object(app_context.sys, 'platform', 'darwin'):
            self.assertEqual(app_context.list_open_apps(), [{'process_name': 'com.apple.textedit', 'window_title': 'TextEdit'}])

    def test_missing_mac_foreground_app_is_not_probed_for_selection(self):
        cocoa = mock.Mock()
        cocoa.NSWorkspace.sharedWorkspace.return_value.frontmostApplication.return_value = None
        with mock.patch.dict(sys.modules, {'AppKit': cocoa}), mock.patch.object(app_context.sys, 'platform', 'darwin'):
            self.assertFalse(app_context.get_foreground_app_context().allows_selection_capture)

    def test_mac_paste_uses_command_key(self):
        keyboard = mock.Mock()
        with mock.patch.dict(sys.modules, {'pyautogui': keyboard}), mock.patch.object(clipboard.sys, 'platform', 'darwin'), mock.patch.object(clipboard.linux_input, 'should_use_virtual_keyboard', return_value=False):
            clipboard.send_shortcut('v')
        keyboard.hotkey.assert_called_once_with('command', 'v')

    def test_mac_tray_joins_cocoa_instead_of_starting_background_mainloop(self):
        cocoa, pystray = mock.Mock(), mock.Mock()
        with mock.patch.dict(sys.modules, {'AppKit': cocoa, 'pystray': pystray}), mock.patch.object(tray.sys, 'platform', 'darwin'), mock.patch.object(tray.SystemTray, '_load_icon_image', return_value=object()), mock.patch.object(tray.threading, 'Thread') as thread:
            tray.SystemTray().start()
        pystray.Icon.return_value.run_detached.assert_called_once_with()
        thread.assert_not_called()
        self.assertIs(pystray.Icon.call_args.kwargs['darwin_nsapplication'], cocoa.NSApplication.sharedApplication.return_value)

    def test_mac_hud_never_starts_tk_in_worker_thread(self):
        hud = overlay.FloatingOverlay()
        with mock.patch.object(overlay.sys, 'platform', 'darwin'), mock.patch.object(macos_overlay, 'start_overlay') as start:
            hud.start()
        start.assert_called_once_with(hud)
        self.assertIsNone(hud.root)

    def test_mac_hud_creation_is_queued_until_main_loop(self):
        helper, cocoa = mock.Mock(), mock.Mock()
        with mock.patch.dict(sys.modules, {'AppKit': cocoa, 'PyObjCTools': types.SimpleNamespace(AppHelper=helper)}), mock.patch.object(macos_overlay, 'CocoaHUD') as factory:
            hud = overlay.FloatingOverlay()
            macos_overlay.start_overlay(hud)
            factory.assert_not_called()
            helper.callAfter.call_args.args[0]()
            factory.assert_called_once_with(hud, cocoa, helper)
            factory.return_value.tick.assert_called_once_with()

    def test_mac_hud_transient_expires_back_to_recording_state(self):
        hud = overlay.FloatingOverlay()
        hud.set_state('listening')
        with mock.patch.object(overlay.time, 'time', return_value=100):
            hud.show_notification('Saved')
            self.assertEqual(macos_overlay.display_text(hud), 'Saved')
        with mock.patch.object(overlay.time, 'time', return_value=200):
            self.assertEqual(macos_overlay.display_text(hud), 'Listening…')


if __name__ == '__main__':
    unittest.main()
