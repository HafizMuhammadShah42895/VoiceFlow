import importlib.util
import io
import sys
import types
import unittest
from pathlib import Path


class _FakeAgent:
    def __init__(self):
        self.hotkey = {"alt", "shift"}
        self.context_hotkey = {"ctrl", "shift"}
        self.ai_presets = []
        self.items = [{
            "id": "item-1",
            "status": "completed",
            "raw_text": "hello",
            "final_text": "Hello.",
        }]

    def get_config(self):
        return {"status": "idle", "hotkey": ["alt", "shift"]}

    def update_config(self, data):
        if not isinstance(data, dict) or not data:
            raise ValueError("Expected a JSON object with the settings to change")
        self.last_config = data

    def get_analytics(self):
        return {"total_words": 2, "sessions": 1}

    def get_insights(self):
        return {"total_words": 2, "sessions": 1, "streak": 1, "days": []}

    def list_open_apps(self):
        return [{"process_name": "slack.exe", "window_title": "Slack"}]

    def correct_history_item(self, job_id, text):
        if not isinstance(text, str) or not text.strip():
            raise ValueError("The corrected text cannot be empty")
        item = self.get_history_item(job_id)
        if not item:
            return None
        item["final_text"] = text
        return {"item": item, "suggestions": [{"spoken": "hello", "replacement": "Hello!"}]}

    def add_replacement(self, spoken, replacement):
        self.text_replacements = f"{spoken} => {replacement}"
        return True

    def get_history(self, limit=100, offset=0, query=""):
        return self.items[offset:offset + limit]

    def get_history_item(self, job_id):
        return next((item for item in self.items if item["id"] == job_id), None)

    def delete_history_item(self, job_id):
        before = len(self.items)
        self.items = [item for item in self.items if item["id"] != job_id]
        return len(self.items) != before

    def clear_history(self):
        deleted = len(self.items)
        self.items = []
        return deleted

    def copy_history_item(self, job_id=None):
        return bool(self.items and (job_id is None or self.get_history_item(job_id)))

    def paste_history_item(self, job_id=None):
        return self.copy_history_item(job_id)

    def retry_history_item(self, _job_id):
        return None

    def transcribe_file(self, filepath):
        self.last_file_path = filepath
        return "Safe transcript"

    local_ai_provider = "ollama"
    local_ai_url = ""
    local_ai_model = "llama3"
    local_ai_api_key = ""


def _load_app_module():
    fake_agent_module = types.ModuleType("dictation_agent")
    fake_agent_module.DictationAgent = _FakeAgent
    fake_agent_module.safe_clipboard_set = lambda text: isinstance(text, str)
    fake_webview_module = types.ModuleType("webview")
    sys.modules["dictation_agent"] = fake_agent_module
    sys.modules["webview"] = fake_webview_module

    app_path = Path(__file__).resolve().parents[1] / "app.py"
    spec = importlib.util.spec_from_file_location("voiceflow_api_test_app", app_path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.module = _load_app_module()

    def setUp(self):
        self.module.agent.items = [{
            "id": "item-1",
            "status": "completed",
            "raw_text": "hello",
            "final_text": "Hello.",
        }]
        self.client = self.module.app.test_client()
        self.base_url = "http://127.0.0.1:5000"
        self.headers = {"X-VoiceFlow-Token": self.module.API_TOKEN}

    def request(self, method, path, **kwargs):
        headers = {**self.headers, **kwargs.pop("headers", {})}
        base_url = kwargs.pop("base_url", self.base_url)
        return self.client.open(path, method=method, headers=headers, base_url=base_url, **kwargs)

    def get(self, path, **kwargs):
        return self.request("GET", path, **kwargs)

    def post(self, path, **kwargs):
        return self.request("POST", path, **kwargs)

    def delete(self, path, **kwargs):
        return self.request("DELETE", path, **kwargs)

    def test_debian_install_uses_its_package_owned_launcher(self):
        import tempfile
        from unittest import mock
        with tempfile.TemporaryDirectory() as directory, \
                mock.patch.object(self.module.sys, "frozen", True, create=True), \
                mock.patch.object(self.module.sys, "executable", "/opt/voiceflow/VoiceFlow"), \
                mock.patch.object(self.module.os.path, "realpath", return_value="/opt/voiceflow/VoiceFlow"), \
                mock.patch("voiceflow_core.linux_desktop.Path.is_file", return_value=True), \
                mock.patch.dict(self.module.os.environ, {"XDG_DATA_HOME": directory}):
            self.module.install_linux_desktop_entry()
            self.assertEqual(list(Path(directory).iterdir()), [])

    def test_portable_install_creates_quoted_user_launcher(self):
        import tempfile
        from unittest import mock
        with tempfile.TemporaryDirectory(prefix="voiceflow launcher ") as directory:
            apps = Path(directory) / "applications"
            icons = Path(directory) / "icons"
            with mock.patch.object(self.module.sys, "frozen", False, create=True), \
                    mock.patch.dict(self.module.os.environ, {"XDG_DATA_HOME": directory}):
                self.module.install_linux_desktop_entry()
            entry = (apps / "voiceflow.desktop").read_text()
            self.assertIn('Exec="', entry)
            self.assertIn('" "', entry)
            self.assertIn('Terminal=false', entry)
            self.assertIn('StartupWMClass=VoiceFlow', entry)
            self.assertTrue((icons / "voiceflow.png").is_file())
            # Check stored filenames; exists() also matches different casing on
            # the default Windows/macOS filesystems used by native CI.
            self.assertNotIn("VoiceFlow.desktop", [path.name for path in apps.iterdir()])

    def test_api_rejects_requests_without_token(self):
        response = self.client.post("/api/history/latest/paste", base_url=self.base_url)
        self.assertEqual(response.status_code, 403)
        wrong = self.post("/api/history/latest/paste", headers={"X-VoiceFlow-Token": "guess"})
        self.assertEqual(wrong.status_code, 403)

    def test_rejects_dns_rebinding_host(self):
        response = self.get("/api/history", base_url="http://attacker.example:5000")
        self.assertEqual(response.status_code, 403)
        page = self.client.get("/", base_url="http://attacker.example:5000")
        self.assertEqual(page.status_code, 403)


    def test_local_ai_routes(self):
        from unittest import mock
        from voiceflow_core import local_ai

        with mock.patch.object(local_ai, "list_models", return_value=["llama3"]) as models:
            response = self.post("/api/local_ai/models", json={"provider": "ollama", "url": "http://localhost:11434"})
        self.assertEqual(response.get_json()["models"], ["llama3"])
        self.assertEqual(models.call_args[0][0].base_url, "http://localhost:11434")
        with mock.patch.object(local_ai, "chat", return_value="OK"):
            self.assertTrue(self.post("/api/local_ai/test", json={"model": "llama3"}).get_json()["ok"])
        refused = self.post("/api/local_ai/test", json={"provider": "openai_compatible",
                                                        "url": "https://api.groq.com/openai/v1"})
        self.assertFalse(refused.get_json()["ok"])
        self.assertIn("local network", refused.get_json()["error"])

    def test_dashboard_supports_personal_keys_without_subscription_controls(self):
        page = self.client.get("/", base_url=self.base_url).get_data(as_text=True)
        self.assertIn('<title>VoiceFlow Desk</title>', page)
        self.assertIn('id="api-key"', page)
        self.assertIn("Groq", page)
        for removed in ('id="pro-card"', 'id="voiceflow-key"', 'id="sidebar-pro"', "pricing.html", "VoiceFlow Pro"):
            self.assertNotIn(removed, page)
        self.assertIn('name="voiceflow-version"', page)
        self.assertEqual(self.get("/api/account").status_code, 404)

    def test_dashboard_embeds_token(self):
        page = self.client.get("/", base_url=self.base_url)
        self.assertEqual(page.status_code, 200)
        self.assertIn(self.module.API_TOKEN, page.get_data(as_text=True))

    def test_config_rejects_empty_body(self):
        response = self.post("/api/config", data="", content_type="application/json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(response.get_json()["ok"])

    def test_open_apps_endpoint(self):
        data = self.get("/api/apps").get_json()
        self.assertEqual(data["apps"][0]["process_name"], "slack.exe")

    def test_correct_history_and_add_replacement(self):
        response = self.post("/api/history/item-1/correct", json={"text": "Hello!"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["item"]["final_text"], "Hello!")
        self.assertEqual(response.get_json()["suggestions"][0]["spoken"], "hello")
        self.assertEqual(self.post("/api/history/item-1/correct", json={"text": " "}).status_code, 400)
        self.assertEqual(self.post("/api/history/missing/correct", json={"text": "x"}).status_code, 404)

        added = self.post("/api/replacements", json={"spoken": "hello", "replacement": "Hello!"}).get_json()
        self.assertTrue(added["added"])
        self.assertEqual(added["text_replacements"], "hello => Hello!")

    def test_show_window_endpoint(self):
        shown = []
        self.module.app.config["SHOW_WINDOW"] = lambda: shown.append(True)
        try:
            self.assertEqual(self.post("/api/show").status_code, 200)
            self.assertEqual(shown, [True])
            self.assertEqual(self.client.post("/api/show", base_url=self.base_url).status_code, 403)
        finally:
            self.module.app.config.pop("SHOW_WINDOW", None)

    def test_analytics_endpoint(self):
        self.assertEqual(self.get("/api/analytics").get_json(), {"total_words": 2, "sessions": 1})
        self.assertEqual(self.get("/api/insights").get_json()["streak"], 1)
        self.assertEqual(self.client.get("/api/insights", base_url=self.base_url).status_code, 403)

    def test_dashboard_pages_remain_accessible(self):
        page = self.client.get("/", base_url=self.base_url).get_data(as_text=True)
        for page_id in ("page-home", "page-history", "page-transcribe", "page-settings-dictation", "page-settings-ai",
                        "page-settings-words", "page-settings-app", "page-guide", "page-about"):
            self.assertIn(f'id="{page_id}"', page)
        self.assertNotIn('id="header-upgrade"', page)
        self.assertNotIn('id="page-pro"', page)
        self.assertIn('data-theme="dark"', page)

    def test_history_contract(self):
        response = self.get("/api/history")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["items"][0]["id"], "item-1")

        copy_response = self.post("/api/history/item-1/copy")
        self.assertEqual(copy_response.status_code, 200)
        self.assertTrue(copy_response.get_json()["ok"])

        delete_response = self.delete("/api/history/item-1")
        self.assertEqual(delete_response.status_code, 200)
        self.assertEqual(self.get("/api/history").get_json()["items"], [])

    def test_latest_route_is_not_treated_as_an_item_id(self):
        response = self.post("/api/history/latest/copy")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["ok"])

    def test_clear_history(self):
        response = self.delete("/api/history")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["deleted"], 1)

    def test_upload_uses_generated_temp_filename(self):
        response = self.post(
            "/api/transcribe_file",
            data={"file": (io.BytesIO(b"not-real-audio"), "../../outside.wav")},
            content_type="multipart/form-data",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["text"], "Safe transcript")
        self.assertTrue(Path(self.module.agent.last_file_path).name.startswith("voiceflow-upload-"))
        self.assertFalse(Path(self.module.agent.last_file_path).exists())

    def test_check_update_endpoint(self):
        response = self.get("/api/check_update")
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertIn("update_available", data)
        self.assertIn("current_version", data)


if __name__ == "__main__":
    unittest.main()
