import json
import os
from contextlib import closing
import sqlite3
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

_TEMP_DIR = tempfile.TemporaryDirectory()
os.environ["VOICEFLOW_CONFIG_FILE"] = str(Path(_TEMP_DIR.name) / "config.json")
os.environ["VOICEFLOW_ANALYTICS_FILE"] = str(Path(_TEMP_DIR.name) / "analytics.json")
os.environ["VOICEFLOW_DATA_DIR"] = _TEMP_DIR.name

import dictation_agent  # noqa: E402  (must import after the environment is set)
from voiceflow_core.app_context import AppContext  # noqa: E402
from voiceflow_core.secrets import CredentialStore  # noqa: E402


class _MemoryKeyring:
    def __init__(self):
        self.values = {}

    def get_password(self, service, account):
        return self.values.get((service, account))

    def set_password(self, service, account, value):
        self.values[(service, account)] = value

    def delete_password(self, service, account):
        self.values.pop((service, account), None)


class _Key:
    def __init__(self, name):
        self.name = name
        self.char = None


def tearDownModule():
    _TEMP_DIR.cleanup()


class DictationAgentTests(unittest.TestCase):
    def setUp(self):
        for name in ("VOICEFLOW_CONFIG_FILE", "VOICEFLOW_ANALYTICS_FILE"):
            Path(os.environ[name]).unlink(missing_ok=True)
        self.keyring = _MemoryKeyring()
        patcher = mock.patch.object(dictation_agent, "CredentialStore", lambda: CredentialStore(self.keyring))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.agent = dictation_agent.DictationAgent()

    def press(self, *names):
        for name in names:
            self.agent._on_press(_Key(name))

    def release(self, *names):
        for name in names:
            self.agent._on_release(_Key(name))

    def test_preset_hotkey_triggers_ai_edit(self):
        self.agent.ai_presets = [{"id": "p", "name": "Formal", "hotkeys": ["ctrl", "space"], "prompt": "Be formal"}]
        with mock.patch.object(self.agent, "_start_ai_edit") as start_ai_edit, \
                mock.patch.object(self.agent, "_start_recording") as start_recording:
            self.press("ctrl_l", "space")
            self.press("space")  # auto-repeat must not fire it twice
        start_ai_edit.assert_called_once_with("Be formal")
        start_recording.assert_not_called()

    def test_main_hotkey_starts_dictation_without_touching_clipboard(self):
        with mock.patch.object(self.agent, "_start_recording") as start_recording, \
                mock.patch.object(dictation_agent, "capture_selection") as capture:
            self.press("alt_l", "shift")
        start_recording.assert_called_once_with(context=False)
        capture.assert_not_called()

    def test_autorepeat_does_not_stop_toggle_recording(self):
        self.agent.dictation_trigger_mode = "toggle"
        self.agent.is_recording = True
        with mock.patch.object(self.agent, "_stop_recording") as stop_recording:
            self.agent.keys_pressed = {"alt", "shift"}
            self.press("shift")  # held key repeating
            stop_recording.assert_not_called()
            self.release("alt", "shift")
            self.press("alt", "shift")  # a fresh press stops it
            stop_recording.assert_called_once()

    def test_invalid_settings_are_rejected_without_partial_changes(self):
        with self.assertRaises(ValueError):
            self.agent.update_config({"writing_style": "casual", "silence_timeout_seconds": "soon"})
        self.assertEqual(self.agent.writing_style, "natural")
        with self.assertRaises(ValueError):
            self.agent.update_config({})
        with self.assertRaises(ValueError):
            self.agent.update_config({"key1": "alt", "key2": "shift", "context_key1": "shift", "context_key2": "alt"})

    def test_settings_are_saved_atomically_without_api_key(self):
        self.agent.update_config({"writing_style": "concise", "api_key": "gsk_secret", "silence_timeout_seconds": 1})
        saved = json.loads(Path(os.environ["VOICEFLOW_CONFIG_FILE"]).read_text(encoding="utf-8"))
        self.assertEqual(saved["writing_style"], "concise")
        self.assertEqual(saved["silence_timeout_seconds"], 3.0)
        self.assertNotIn("api_key", saved)
        self.assertNotIn("context_aware_dictation", saved)
        self.assertEqual(self.keyring.get_password("VoiceFlow", "groq-api-key"), "gsk_secret")

    def test_recording_sound_preference_survives_restart_and_mutes_all_cues(self):
        self.assertTrue(self.agent.get_config()['recording_sounds'])
        self.agent.update_config({'recording_sounds': False})
        restarted = dictation_agent.DictationAgent()
        self.assertFalse(restarted.get_config()['recording_sounds'])
        with mock.patch.object(dictation_agent, '_play_sound') as play:
            restarted._play_cue('start')
            restarted._play_cue('stop')
            play.assert_not_called()
            restarted.update_config({'recording_sounds': True})
            restarted._play_cue('start')
            play.assert_called_once_with('start')

    def test_background_issue_is_available_without_exposing_provider_details(self):
        self.agent.overlay.set_state('listening')
        self.agent.overlay.show_error('Provider failed: private text and gsk_secret')
        config = self.agent.get_config()
        self.assertEqual(self.agent.overlay.current_state, 'listening')
        self.assertIn('last action', config['last_notice']['message'])
        self.assertNotIn('gsk_secret', json.dumps(config))
        self.assertNotIn('private text', json.dumps(config))

    def test_legacy_plaintext_key_moves_to_keyring(self):
        config_path = Path(os.environ["VOICEFLOW_CONFIG_FILE"])
        config_path.write_text(json.dumps({"api_key": "gsk_legacy", "writing_style": "bogus"}), encoding="utf-8")
        agent = dictation_agent.DictationAgent()
        self.assertEqual(agent.api_key, "gsk_legacy")
        self.assertEqual(agent.writing_style, "natural")
        self.assertNotIn("api_key", json.loads(config_path.read_text(encoding="utf-8")))

    def test_api_key_kept_in_settings_when_keyring_rejects_writes(self):
        # e.g. Linux without GNOME Keyring/KWallet: the key must survive a restart.
        self.keyring.set_password = mock.Mock(side_effect=RuntimeError("no secret service"))
        self.agent.update_config({"api_key": "gsk_fallback"})
        saved = json.loads(Path(os.environ["VOICEFLOW_CONFIG_FILE"]).read_text(encoding="utf-8"))
        self.assertEqual(saved["api_key"], "gsk_fallback")
        self.assertEqual(dictation_agent.DictationAgent().api_key, "gsk_fallback")

    def test_own_key_unlocks_ai_and_is_never_returned_to_the_dashboard(self):
        self.agent.update_config({"api_key": "gsk_own", "main_dictation_ai": True})
        config = self.agent.get_config()
        self.assertTrue(config["api_key_configured"])
        self.assertTrue(config["main_dictation_ai"])
        self.assertEqual(config["api_key"], "")
        self.assertNotIn("gsk_own", json.dumps(config))
        self.assertNotIn("voiceflow_key_configured", config)
        with mock.patch.object(dictation_agent.LLMService, "enhance_with_llm", return_value="Rewritten") as rewrite:
            self.assertEqual(self.agent._rewrite_selected_text("original", "be concise"), "Rewritten")
        self.assertEqual(rewrite.call_args.kwargs["api_key"], "gsk_own")
        self.assertFalse(rewrite.call_args.kwargs["use_local_llm"])
        self.agent.update_config({"clear_api_key": True})
        self.assertFalse(self.agent.get_config()["api_key_configured"])
        self.assertEqual(dictation_agent.DictationAgent().api_key, "")

    def test_obsolete_credentials_do_not_override_the_personal_key(self):
        config_path = Path(os.environ["VOICEFLOW_CONFIG_FILE"])
        config_path.write_text(json.dumps({"api_key": "gsk_legacy", "voiceflow_key": "vf_live_obsolete"}), encoding="utf-8")
        self.keyring.set_password("VoiceFlow", "voiceflow-pro-key", "vf_live_old_keyring")
        agent = dictation_agent.DictationAgent()
        self.assertEqual(agent.api_key, "gsk_legacy")
        self.assertFalse(hasattr(agent, "voiceflow_key"))
        agent.save_config()
        self.assertNotIn("voiceflow_key", json.loads(config_path.read_text(encoding="utf-8")))
        with self.assertRaisesRegex(ValueError, "own Groq API key"):
            agent.update_config({"api_key": "vf_live_obsolete"})

    def test_personal_key_reaches_speech_polish_and_smart_reply(self):
        self.agent.update_config({"api_key": "gsk_own", "main_dictation_ai": True, "transcription_engine": "groq"})
        for context_reply in (False, True):
            with self.subTest(context_reply=context_reply), \
                    mock.patch.object(dictation_agent.threading, "Thread") as thread, \
                    mock.patch.object(self.agent.transcriber, "transcribe_raw", return_value="spoken words") as speech, \
                    mock.patch.object(dictation_agent.LLMService, "apply_post_processing", return_value="Polished words") as polish, \
                    mock.patch.object(dictation_agent, "safe_clipboard_get", return_value="A message"), \
                    mock.patch.object(dictation_agent, "type_or_paste", return_value=True):
                self.agent._process_recording(b"\0\0", None, context_reply)
                thread.call_args.kwargs["target"]()
            self.assertEqual(speech.call_args.kwargs["api_key"], "gsk_own")
            self.assertEqual(polish.call_args.kwargs["api_key"], "gsk_own")
            self.assertEqual(polish.call_args.kwargs["is_context_recording"], context_reply)

    def test_personal_key_reaches_file_transcription(self):
        self.agent.update_config({"api_key": "gsk_own", "transcription_engine": "groq"})
        with mock.patch.object(self.agent.transcriber, "transcribe_file", return_value="File words") as speech:
            self.assertEqual(self.agent.transcribe_file("test.wav"), "File words")
        self.assertEqual(speech.call_args.kwargs["api_key"], "gsk_own")


    def test_no_dictation_or_ai_edits_in_password_fields(self):
        password_box = AppContext(process_name="app.exe", in_password_field=True)
        with mock.patch.object(dictation_agent, "get_foreground_app_context", return_value=password_box),                 mock.patch.object(self.agent.audio, "start_recording") as start,                 mock.patch.object(self.agent.overlay, "show_notification") as notify,                 mock.patch.object(dictation_agent, "_play_sound"):
            self.agent._start_recording(context=False)
            self.agent.status = "ai_edit"
            with mock.patch.object(self.agent, "_wait_for_hotkey_release"),                     mock.patch.object(dictation_agent, "capture_selection") as capture:
                self.agent._trigger_ai_edit("Fix grammar")
        start.assert_not_called()
        capture.assert_not_called()
        self.assertFalse(self.agent.is_recording)
        self.assertEqual(self.agent.status, "idle")
        self.assertEqual([call.args[0] for call in notify.call_args_list],
                         ["Dictation is off in password fields", "AI edits are off in password fields"])

    def test_local_ai_settings_are_saved_and_must_be_local(self):
        self.agent.update_config({"use_local_llm": True, "local_ai_provider": "openai_compatible",
                                  "local_ai_url": "http://localhost:1234/v1/", "local_ai_model": "qwen2.5-7b"})
        config = self.agent.local_ai_config()
        self.assertEqual((config.provider, config.base_url, config.model),
                         ("openai_compatible", "http://localhost:1234/v1", "qwen2.5-7b"))
        restarted = dictation_agent.DictationAgent()
        self.assertEqual(restarted.local_ai_config().model, "qwen2.5-7b")
        self.assertTrue(restarted.use_local_llm)
        for url in ("https://api.groq.com/openai/v1", "https://api.openai.com/v1", "http://8.8.8.8:11434"):
            with self.assertRaisesRegex(ValueError, "local network"):
                self.agent.update_config({"local_ai_url": url})
        self.agent.update_config({"local_ai_url": "http://192.168.1.20:11434", "local_ai_api_key": "secret-local-key"})
        shown = self.agent.get_config()
        self.assertTrue(shown["local_ai_api_key_configured"])
        self.assertNotIn("secret-local-key", json.dumps(shown))

    def test_dashboard_look_is_saved(self):
        self.assertEqual((self.agent.ui_theme, self.agent.ui_accent), ("dark", "violet"))
        self.agent.update_config({"ui_theme": "light", "ui_accent": "teal"})
        restarted = dictation_agent.DictationAgent()
        self.assertEqual((restarted.ui_theme, restarted.ui_accent), ("light", "teal"))
        self.assertEqual(restarted.get_config()["ui_theme"], "light")
        with self.assertRaises(ValueError):
            self.agent.update_config({"ui_theme": "neon"})

    def test_insights_combine_history_and_lifetime_totals(self):
        self.agent._update_analytics("one two three")
        before = self.agent.get_insights()["today_words"]
        job_id = self.agent.history.create(status="transcribing")
        self.agent.history.complete(job_id, "hello there")
        insights = self.agent.get_insights()
        self.assertEqual(insights["total_words"], 3)
        self.assertEqual(insights["today_words"], before + 2)
        self.assertGreaterEqual(insights["streak"], 1)
        self.assertEqual(len(insights["days"]), 7)

    def test_analytics_count_each_dictation_once(self):
        self.agent._update_analytics("one two three")
        self.agent._update_analytics("four")
        self.assertEqual(self.agent.get_analytics(), {"total_words": 4, "sessions": 2})

    def test_retention_purge_removes_old_history(self):
        job_id = self.agent.history.create(status="listening")
        old = (datetime.now(timezone.utc) - timedelta(days=40)).isoformat(timespec="milliseconds")
        with closing(sqlite3.connect(self.agent.history.database_path)) as connection, connection:
            connection.execute("UPDATE dictations SET created_at = ? WHERE id = ?", (old, job_id))
        self.agent.history_retention_days = 30
        self.agent._purge_history(force=True)
        self.assertIsNone(self.agent.history.get(job_id))

    def test_profile_overrides_main_settings_for_its_app(self):
        from voiceflow_core.app_context import AppContext

        self.agent.update_config({
            "main_dictation_ai": False,
            "writing_style": "natural",
            "writing_profiles": [
                {"name": "Work chat", "apps": ["slack.exe"], "writing_style": "concise",
                 "ai_polish": "on", "instructions": "Keep it short."},
                {"name": "Just type", "apps": ["chrome.exe"], "ai_polish": "off"},
            ],
        })
        slack = AppContext(process_name="slack.exe", category="chat", instruction="built-in chat rule")
        profile = dictation_agent.profile_for_app(self.agent.writing_profiles, slack.process_name)
        self.assertEqual(
            self.agent._writing_settings(profile, slack),
            {"ai_polish": True, "writing_style": "concise", "instruction": "Keep it short."},
        )

        self.agent.main_dictation_ai = True
        chrome = AppContext(process_name="chrome.exe", category="browser", instruction="built-in browser rule")
        profile = dictation_agent.profile_for_app(self.agent.writing_profiles, chrome.process_name)
        self.assertFalse(self.agent._writing_settings(profile, chrome)["ai_polish"])

        # No profile: main settings and the built-in app rule apply.
        notepad = AppContext(process_name="notepad.exe", instruction="")
        self.assertEqual(
            self.agent._writing_settings(None, notepad),
            {"ai_polish": True, "writing_style": "natural", "instruction": ""},
        )
        saved = json.loads(Path(os.environ["VOICEFLOW_CONFIG_FILE"]).read_text(encoding="utf-8"))
        self.assertEqual([p["name"] for p in saved["writing_profiles"]], ["Work chat", "Just type"])

    def test_recording_start_remembers_the_apps_profile(self):
        from voiceflow_core.app_context import AppContext

        self.agent.writing_profiles = [{"name": "Work chat", "apps": ["slack.exe"], "writing_style": "default",
                                        "ai_polish": "default", "instructions": "", "id": "p1"}]
        with mock.patch.object(dictation_agent, "get_foreground_app_context",
                               return_value=AppContext(process_name="slack.exe")), \
                mock.patch.object(self.agent.audio, "start_recording"), \
                mock.patch.object(dictation_agent, "_play_sound"):
            self.agent._start_recording(context=False)
        self.assertEqual(self.agent._active_profile["name"], "Work chat")
        job = self.agent.history.get(self.agent._active_history_id)
        self.assertEqual(job["metadata"]["profile"], "Work chat")

    def test_correction_suggests_and_adds_replacements(self):
        job_id = self.agent.history.create(status="transcribing")
        self.agent.history.complete(job_id, "Deploy with docker compose")
        result = self.agent.correct_history_item(job_id, "Deploy with docker-compose")
        self.assertEqual(result["item"]["final_text"], "Deploy with docker-compose")
        self.assertEqual(result["suggestions"], [{"spoken": "docker compose", "replacement": "docker-compose"}])

        self.assertTrue(self.agent.add_replacement("docker compose", "docker-compose"))
        self.assertFalse(self.agent.add_replacement("Docker Compose", "something else"))
        self.assertEqual(self.agent.text_replacements, "docker compose => docker-compose")
        with self.assertRaises(ValueError):
            self.agent.add_replacement("a => b", "c")
        with self.assertRaises(ValueError):
            self.agent.correct_history_item(job_id, "   ")
        self.assertIsNone(self.agent.correct_history_item("missing", "text"))


if __name__ == "__main__":
    unittest.main()
