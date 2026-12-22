import tempfile
import unittest
from pathlib import Path

from voiceflow_core.history import DictationHistory, DictationStatus


class DictationHistoryTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.history = DictationHistory(Path(self.temp_dir.name) / "history.db")

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_records_complete_dictation_and_analytics(self):
        job_id = self.history.create(status=DictationStatus.LISTENING, mode="dictation")
        self.history.transition(job_id, DictationStatus.TRANSCRIBING, duration_ms=1250)
        self.history.transition(job_id, DictationStatus.POLISHING, raw_text="hello um world")
        result = self.history.complete(job_id, "Hello world.")

        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["raw_text"], "hello um world")
        self.assertEqual(result["final_text"], "Hello world.")
        self.assertEqual(self.history.analytics(), {"total_words": 2, "sessions": 1})

    def _completed(self, text, when, app=None):
        job_id = self.history.create(status=DictationStatus.TRANSCRIBING, metadata={"process_name": app} if app else {})
        self.history.complete(job_id, text)
        with self.history._connection() as connection:
            connection.execute("UPDATE dictations SET created_at = ? WHERE id = ?",
                               (when.isoformat(timespec="milliseconds"), job_id))

    def test_insights_count_words_per_day_streak_and_apps(self):
        from datetime import datetime, timedelta, timezone

        now = datetime(2026, 10, 20, 12, 0, tzinfo=timezone.utc)
        self._completed("one two three", now, "slack.exe")
        self._completed("four five", now - timedelta(hours=1), "slack.exe")
        self._completed("six", now - timedelta(days=1), "outlook.exe")
        self._completed("seven eight", now - timedelta(days=2))
        self._completed("old words here", now - timedelta(days=10))
        self._completed("older", now - timedelta(days=11))
        failed = self.history.create(status=DictationStatus.TRANSCRIBING)
        self.history.fail(failed, "No speech", code="no_speech")

        insights = self.history.insights(days=7, now=now)
        self.assertEqual(len(insights["days"]), 7)
        self.assertEqual(insights["days"][-1]["date"], now.astimezone().date().isoformat())
        self.assertEqual(insights["today_words"] + insights["days"][-2]["words"] + insights["days"][-3]["words"], 8)
        self.assertEqual(insights["period_words"], 8)
        self.assertEqual(insights["streak"], 3)
        self.assertEqual(insights["best_streak"], 3)
        self.assertEqual(insights["active_days"], 5)
        self.assertEqual(insights["top_apps"][0], {"name": "slack.exe", "dictations": 2})

    def test_streak_survives_until_the_day_ends(self):
        from datetime import datetime, timedelta, timezone

        now = datetime(2026, 10, 20, 12, 0, tzinfo=timezone.utc)
        self._completed("yesterday", now - timedelta(days=1))
        self._completed("before", now - timedelta(days=2))
        self.assertEqual(self.history.insights(now=now)["streak"], 2)
        self.assertEqual(self.history.insights(now=now + timedelta(days=2))["streak"], 0)

    def test_search_latest_and_delete(self):
        first = self.history.create(mode="file", status=DictationStatus.TRANSCRIBING)
        self.history.complete(first, "Alpha transcript")
        second = self.history.create(mode="dictation", status=DictationStatus.LISTENING)
        self.history.fail(second, "No speech", code="no_speech")

        self.assertEqual(self.history.latest()["id"], first)
        self.assertEqual(len(self.history.list(query="Alpha")), 1)
        self.assertTrue(self.history.delete(first))
        self.assertIsNone(self.history.get(first))

    def test_rejects_invalid_transition(self):
        job_id = self.history.create(status=DictationStatus.LISTENING)
        with self.assertRaises(ValueError):
            self.history.transition(job_id, DictationStatus.COMPLETED)

    def test_recovers_interrupted_job_and_preserves_audio_for_retry(self):
        job_id = self.history.create(status=DictationStatus.LISTENING)
        audio_path = self.history.save_recovery_audio(job_id, b"\x00\x00" * 160, 16000)
        self.history.transition(job_id, DictationStatus.TRANSCRIBING, audio_path=audio_path)

        reopened = DictationHistory(self.history.database_path)
        recovered = reopened.get(job_id)
        self.assertEqual(recovered["status"], "failed")
        self.assertEqual(recovered["error_code"], "interrupted")
        self.assertTrue(Path(recovered["audio_path"]).exists())

    def test_clear_removes_rows_and_recovery_audio(self):
        job_id = self.history.create(status=DictationStatus.LISTENING)
        audio_path = self.history.save_recovery_audio(job_id, b"\x00\x00" * 160, 16000)
        self.history.transition(job_id, DictationStatus.TRANSCRIBING, audio_path=audio_path)

        self.assertEqual(self.history.clear(), 1)
        self.assertEqual(self.history.list(), [])
        self.assertFalse(Path(audio_path).exists())

    def test_update_final_text_keeps_status_and_marks_correction(self):
        job_id = self.history.create(mode="dictation", status=DictationStatus.TRANSCRIBING)
        self.history.complete(job_id, "Run docker compose")
        updated = self.history.update_final_text(job_id, "Run docker-compose")
        self.assertEqual(updated["final_text"], "Run docker-compose")
        self.assertEqual(updated["status"], "completed")
        self.assertIn("corrected_at", updated["metadata"])
        self.assertIsNone(self.history.update_final_text("missing", "x"))


if __name__ == "__main__":
    unittest.main()
