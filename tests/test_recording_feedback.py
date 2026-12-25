import unittest
from unittest import mock

from voiceflow_core.overlay import FloatingOverlay
from voiceflow_core.macos_overlay import display_text
from voiceflow_core.hud_icons import notification_icon, render_icon, render_content
from voiceflow_core.transcription import TranscriptionService


class RecordingFeedbackTests(unittest.TestCase):
    def test_error_does_not_interrupt_recording_or_claim_success(self):
        hud = FloatingOverlay()
        hud.set_state('listening')
        hud.show_error('Groq rejected the API key: secret provider payload')
        self.assertEqual(hud.current_state, 'listening')
        self.assertEqual(hud.message_text, '')
        self.assertEqual(display_text(hud), 'Listening')
        self.assertNotIn('secret', hud.last_notice['message'])
        hud.set_state('idle')
        self.assertEqual(display_text(hud), '')

    def test_failed_work_disappears_when_pipeline_finishes(self):
        hud = FloatingOverlay()
        hud.set_state('ai_edit')
        hud.show_error('Could not paste the edited text')
        hud.set_state('idle')
        self.assertEqual(hud.current_state, 'idle')
        self.assertEqual(display_text(hud), '')
        self.assertIn('History', hud.last_notice['message'])

    def test_helpful_hint_retains_its_duration_without_resuming_finished_work(self):
        hud = FloatingOverlay()
        hud.set_state('ai_edit')
        with mock.patch('time.time', return_value=100):
            hud.show_notification('Select text first')
            hud.set_state('idle')
            self.assertEqual(display_text(hud), 'Select text first')
        with mock.patch('time.time', return_value=103):
            self.assertEqual(display_text(hud), '')
        self.assertNotEqual(notification_icon('Select text first'), 'check')
        self.assertNotEqual(notification_icon('Dictation cancelled'), 'check')

    def test_local_model_failures_are_not_reported_as_silence(self):
        notify = mock.Mock()
        service = TranscriptionService(on_error=notify)
        with mock.patch.object(service, 'get_whisper_model', return_value=None):
            self.assertIsNone(service.transcribe_raw(b'\0\0'))
        self.assertIn('could not load', service.last_error)
        notify.assert_called_once()
        model = mock.Mock()
        model.transcribe.return_value = ([], None)
        with mock.patch.object(service, 'get_whisper_model', return_value=model):
            self.assertEqual(service.transcribe_raw(b'\0\0'), '')
        self.assertEqual(service.last_error, '')

    def test_local_transcription_failure_has_recoverable_guidance(self):
        service = TranscriptionService()
        model = mock.Mock()
        model.transcribe.side_effect = RuntimeError('synthetic failure')
        with mock.patch.object(service, 'get_whisper_model', return_value=model):
            self.assertIsNone(service.transcribe_raw(b'\0\0'))
        self.assertIn('History', service.last_error)

    def test_icons_have_consistent_resolution_and_visible_strokes(self):
        for kind in ('microphone', 'processing', 'edit', 'check', 'pause', 'shield', 'selection', 'info'):
            with self.subTest(kind=kind):
                icon = render_icon(kind)
                self.assertEqual(icon.size, (32, 32))
                self.assertEqual(icon.mode, 'RGBA')
                self.assertIsNotNone(icon.getbbox())

    def test_bundled_font_renders_readable_bounded_status_labels(self):
        short = render_content('microphone', 'Listening')
        wrapped = render_content('shield', 'Dictation is off in password fields')
        self.assertGreater(short.width, 60)
        self.assertLessEqual(wrapped.width, 344)
        self.assertGreaterEqual(wrapped.height, short.height)
        self.assertIsNotNone(short.getbbox())
