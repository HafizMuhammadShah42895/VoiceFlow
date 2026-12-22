import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from voiceflow_core import local_ai


class _FakeLocalAI(BaseHTTPRequestHandler):
    """Answers like Ollama (/api/...) and like an OpenAI-compatible server (/v1/...)."""

    requests = []
    chat_status = 200

    def _send(self, status, payload):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        type(self).requests.append(("GET", self.path, self.headers.get("Authorization"), None))
        if self.path == "/api/tags":
            return self._send(200, {"models": [{"name": "llama3:latest"}, {"name": "qwen3:8b"}]})
        if self.path == "/v1/models":
            return self._send(200, {"data": [{"id": "lmstudio-community/gemma-3"}]})
        self._send(404, {})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)))
        type(self).requests.append(("POST", self.path, self.headers.get("Authorization"), body))
        if type(self).chat_status != 200:
            return self._send(type(self).chat_status, {"error": "model not found"})
        if self.path == "/api/chat":
            return self._send(200, {"message": {"content": "<think>hmm</think>  Fixed by Ollama."}})
        if self.path == "/v1/chat/completions":
            return self._send(200, {"choices": [{"message": {"content": "Fixed by LM Studio."}}]})
        self._send(404, {})

    def log_message(self, *args):
        pass


class LocalAITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), _FakeLocalAI)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        _FakeLocalAI.requests = []
        _FakeLocalAI.chat_status = 200

    def test_only_local_addresses_are_allowed(self):
        for url in ("http://localhost:11434", "http://127.0.0.1:1234/v1", "http://192.168.1.5:11434",
                    "http://10.0.0.2:8080/v1", "http://[::1]:11434", "http://my-pc:11434", "http://studio.local:1234"):
            self.assertTrue(local_ai.is_local_address(url), url)
        for url in ("https://api.groq.com/openai/v1", "https://api.openai.com/v1", "http://8.8.8.8:11434",
                    "https://generativelanguage.googleapis.com", "ftp://localhost", "not a url"):
            self.assertFalse(local_ai.is_local_address(url), url)

    def test_cloud_addresses_are_refused_before_any_request(self):
        config = local_ai.LocalAIConfig("openai_compatible", "https://api.groq.com/openai/v1", "llama")
        with self.assertRaises(local_ai.LocalAIError) as raised:
            local_ai.chat(config, "s", "t", 0.0)
        self.assertIn("local network", raised.exception.message)

    def test_default_addresses(self):
        self.assertEqual(local_ai.LocalAIConfig().base_url, "http://localhost:11434")
        self.assertEqual(local_ai.LocalAIConfig("openai_compatible").base_url, "http://localhost:1234/v1")

    def test_ollama_models_and_chat(self):
        config = local_ai.LocalAIConfig("ollama", self.base, "llama3")
        self.assertEqual(local_ai.list_models(config), ["llama3:latest", "qwen3:8b"])
        self.assertEqual(local_ai.chat(config, "Fix grammar.", "she dont", 0.2), "Fixed by Ollama.")
        body = _FakeLocalAI.requests[-1][3]
        self.assertEqual(body["model"], "llama3")
        self.assertEqual(body["options"], {"temperature": 0.2})
        self.assertEqual(body["messages"][0], {"role": "system", "content": "Fix grammar."})

    def test_openai_compatible_models_chat_and_key(self):
        config = local_ai.LocalAIConfig("openai_compatible", self.base + "/v1", "gemma-3", "local-secret")
        self.assertEqual(local_ai.list_models(config), ["lmstudio-community/gemma-3"])
        self.assertEqual(local_ai.chat(config, "s", "t", 0.0), "Fixed by LM Studio.")
        method, path, auth, body = _FakeLocalAI.requests[-1]
        self.assertEqual((method, path, auth), ("POST", "/v1/chat/completions", "Bearer local-secret"))
        self.assertEqual(body["model"], "gemma-3")

    def test_clear_errors(self):
        offline = local_ai.LocalAIConfig("ollama", "http://127.0.0.1:9", "llama3")
        with self.assertRaises(local_ai.LocalAIError) as raised:
            local_ai.list_models(offline)
        self.assertEqual(raised.exception.short, "Local AI is offline")
        _FakeLocalAI.chat_status = 404
        with self.assertRaises(local_ai.LocalAIError) as raised:
            local_ai.chat(local_ai.LocalAIConfig("ollama", self.base, "missing-model"), "s", "t", 0.0)
        self.assertEqual(raised.exception.short, "Local AI model not found")


if __name__ == "__main__":
    unittest.main()
