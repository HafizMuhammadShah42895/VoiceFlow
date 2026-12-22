"""Personal-key and local-engine routing, without live provider requests."""

import os
import tempfile
import unittest
from types import SimpleNamespace
from unittest import mock

from voiceflow_core import local_ai
from voiceflow_core.llm import GROQ_CHAT_MODEL, LLMService, NO_AI_ENGINE
from voiceflow_core.transcription import GROQ_WHISPER_MODEL, TranscriptionService


class ProviderRoutingTests(unittest.TestCase):
    key = "gsk_personal_test_key"

    def setUp(self):
        patcher = mock.patch("groq.Groq")
        self.groq = patcher.start()
        self.addCleanup(patcher.stop)
        self.client = self.groq.return_value.__enter__.return_value
        self.client.chat.completions.create.return_value = SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="  Fixed text.  "))]
        )
        self.client.audio.transcriptions.create.return_value = "  Hello.  "

    def test_own_key_powers_cloud_ai_directly(self):
        result = LLMService._chat("Fix grammar.", "she dont", self.key, False, 0.2)
        self.assertEqual(result, "Fixed text.")
        self.groq.assert_called_once_with(api_key=self.key)
        self.client.chat.completions.create.assert_called_once_with(
            model=GROQ_CHAT_MODEL,
            messages=[{"role": "system", "content": "Fix grammar."},
                      {"role": "user", "content": "she dont"}],
            temperature=0.2,
        )
        self.groq.return_value.__exit__.assert_called_once()

    def test_local_ai_works_without_a_key_and_wins_when_enabled(self):
        config = local_ai.LocalAIConfig("openai_compatible", "http://localhost:1234/v1", "model")
        for key in ("", self.key):
            with self.subTest(key=bool(key)), mock.patch.object(local_ai, "chat", return_value="Local answer") as chat:
                self.assertEqual(LLMService._chat("s", "t", key, True, 0.0, local_ai_config=config), "Local answer")
                chat.assert_called_once_with(config, "s", "t", 0.0)
        self.groq.assert_not_called()

    def test_local_failure_does_not_send_text_to_cloud(self):
        errors = []
        with mock.patch.object(local_ai, "chat", side_effect=local_ai.LocalAIError("offline", "Local AI is offline")):
            self.assertIsNone(LLMService._chat("s", "private text", self.key, True, 0.0, on_error=errors.append))
        self.assertEqual(errors, ["Local AI is offline"])
        self.groq.assert_not_called()

    def test_missing_key_explains_free_setup(self):
        errors = []
        self.assertIsNone(LLMService._chat("s", "t", "", False, 0.0, on_error=errors.append))
        self.assertEqual(errors, [NO_AI_ENGINE])
        self.groq.assert_not_called()

    def test_groq_errors_are_actionable_and_do_not_expose_provider_payloads(self):
        for status, expected in ((401, "API key"), (403, "API key"), (429, "usage limit"), (503, "connection")):
            with self.subTest(status=status), mock.patch("voiceflow_core.llm.log") as log:
                error = RuntimeError("private text and secret-key from provider")
                error.status_code = status
                self.client.chat.completions.create.side_effect = error
                errors = []
                self.assertIsNone(LLMService._chat("s", "t", self.key, False, 0.0, on_error=errors.append))
                self.assertIn(expected, errors[0])
                self.assertNotIn("private text", str(log.call_args_list) + str(errors))

    def test_empty_ai_response_preserves_dictation(self):
        self.client.chat.completions.create.return_value.choices[0].message.content = None
        result = LLMService.apply_post_processing("my original words", self.key, main_dictation_ai=True)
        self.assertEqual(result, "my original words")

    def test_cloud_speech_uses_same_personal_key(self):
        service = TranscriptionService()
        raw = b"\0\0" * 1600
        self.assertEqual(service.transcribe_raw(raw, engine="groq", api_key=self.key,
                                                language="ur", custom_vocabulary="VoiceFlow"), "Hello.")
        self.groq.assert_called_once_with(api_key=self.key)
        args = self.client.audio.transcriptions.create.call_args.kwargs
        self.assertEqual(args["model"], GROQ_WHISPER_MODEL)
        self.assertEqual(args["language"], "ur")
        self.assertIn("VoiceFlow", args["prompt"])
        self.assertTrue(args["file"][0].endswith(".wav"))
        self.assertEqual(args["file"][1][:4], b"RIFF")
        self.assertEqual(service.last_error, "")
        self.groq.return_value.__exit__.assert_called_once()

    def test_auto_language_and_file_transcription(self):
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(directory, "recording.wav")
            with open(path, "wb") as audio:
                audio.write(b"sample audio")
            self.assertEqual(TranscriptionService().transcribe_file(path, engine="groq", api_key=self.key), "Hello.")
        args = self.client.audio.transcriptions.create.call_args.kwargs
        self.assertNotIn("language", args)
        self.assertEqual(args["file"], ("recording.wav", b"sample audio"))

    def test_speech_provider_errors_are_safe_and_clear_after_success(self):
        errors = []
        service = TranscriptionService(on_error=errors.append)
        error = RuntimeError("private recording and secret key from provider")
        error.status_code = 429
        self.client.audio.transcriptions.create.side_effect = error
        with mock.patch("voiceflow_core.transcription.log") as log:
            self.assertIsNone(service.transcribe_raw(b"\0\0", engine="groq", api_key=self.key))
        self.assertEqual(errors, ["Groq usage limit reached"])
        self.assertIn("Local Whisper", service.last_error)
        self.assertNotIn("private recording", str(log.call_args_list) + service.last_error)
        self.client.audio.transcriptions.create.side_effect = None
        self.assertEqual(service.transcribe_raw(b"\0\0", engine="groq", api_key=self.key), "Hello.")
        self.assertEqual(service.last_error, "")

    def test_speech_without_key_explains_setup(self):
        service = TranscriptionService()
        self.assertIsNone(service.transcribe_raw(b"\0\0", engine="groq"))
        self.assertIn("your own Groq API key", service.last_error)
        self.assertIn("Local Whisper", service.last_error)
        self.groq.assert_not_called()

    def test_local_speech_needs_no_key_or_cloud_connection(self):
        service = TranscriptionService()
        with mock.patch.object(service, "_transcribe_local", return_value="Local words") as transcribe:
            self.assertEqual(service.transcribe_raw(b"\0\0", engine="local"), "Local words")
        transcribe.assert_called_once()
        self.groq.assert_not_called()


if __name__ == "__main__":
    unittest.main()
