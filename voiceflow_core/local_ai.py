"""Local AI for AI Polish, Voice Edit, Grammar fix and Smart Reply in the free version.

Two kinds of local AI programs are supported:
- Ollama (its own API, default http://localhost:11434)
- any "OpenAI-compatible" local server: LM Studio, Jan, llama.cpp server, LocalAI, vLLM,
  GPT4All and others (default http://localhost:1234/v1, LM Studio's address)

Only addresses on this computer or the local network are accepted here. Cloud AI
uses the separate Groq API key setting.
"""

from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass
from urllib.parse import urlsplit

PROVIDERS = {
    "ollama": {"label": "Ollama", "url": "http://localhost:11434"},
    "openai_compatible": {"label": "Other local AI server", "url": "http://localhost:1234/v1"},
}
DEFAULT_PROVIDER = "ollama"
DEFAULT_MODEL = "llama3"
LAN_SUFFIXES = (".local", ".lan", ".home", ".internal", ".home.arpa", ".localhost")
# Reasoning models (DeepSeek-R1, Qwen3...) put their thinking in <think> tags before the answer.
THINK_BLOCK = re.compile(r"<think>.*?</think>\s*", re.DOTALL | re.IGNORECASE)


class LocalAIError(Exception):
    def __init__(self, message: str, short: str):
        super().__init__(message)
        self.message = message
        self.short = short


@dataclass(frozen=True)
class LocalAIConfig:
    provider: str = DEFAULT_PROVIDER
    url: str = ""
    model: str = DEFAULT_MODEL
    api_key: str = ""

    @property
    def base_url(self) -> str:
        return normalize_url(self.provider, self.url)


def normalize_url(provider: str, url: str) -> str:
    url = (url or "").strip().rstrip("/")
    return url or PROVIDERS.get(provider, PROVIDERS[DEFAULT_PROVIDER])["url"]


def is_local_address(url: str) -> bool:
    """True for this computer and the local network (home or office), never for cloud services."""
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
    except ValueError:
        return False
    if parts.scheme not in {"http", "https"} or not host:
        return False
    if host == "localhost":
        return True
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        # A computer name on the local network: "my-pc", "studio.local", "nas.lan".
        return "." not in host or host.endswith(LAN_SUFFIXES)
    return ip.is_loopback or ip.is_private or ip.is_link_local


def _client(timeout: float):
    import httpx

    # trust_env=False: never send local requests through a system proxy.
    return httpx.Client(timeout=timeout, trust_env=False)


def _headers(config: LocalAIConfig) -> dict:
    return {"Authorization": f"Bearer {config.api_key}"} if config.api_key else {}


def _check(config: LocalAIConfig) -> str:
    base = config.base_url
    if not is_local_address(base):
        raise LocalAIError(
            "Local AI must run on this computer or your local network. For cloud AI, add your Groq API key in Settings.",
            "Local AI address not allowed",
        )
    return base


def _request(config: LocalAIConfig, method: str, path: str, timeout: float, **kwargs) -> dict:
    import httpx

    base = _check(config)
    name = PROVIDERS.get(config.provider, PROVIDERS[DEFAULT_PROVIDER])["label"]
    try:
        with _client(timeout) as client:
            response = client.request(method, base + path, headers=_headers(config), **kwargs)
    except httpx.TimeoutException:
        raise LocalAIError(f"{name} took too long to answer. A smaller model is faster.", "Local AI too slow") from None
    except httpx.HTTPError:
        raise LocalAIError(f"{name} is not running at {base}. Start it, then try again.", "Local AI is offline") from None
    if response.status_code == 404 and config.model and method == "POST":
        raise LocalAIError(f"The model “{config.model}” was not found in {name}. "
                           "Download it there or pick another model.", "Local AI model not found")
    if response.status_code in {401, 403}:
        raise LocalAIError(f"{name} refused the request. Check its API key.", "Local AI key refused")
    if response.status_code >= 400:
        raise LocalAIError(f"{name} answered with an error ({response.status_code}).", "Local AI error")
    try:
        data = response.json()
    except ValueError:
        raise LocalAIError(f"{name} sent an answer VoiceFlow Desk could not read.", "Local AI error") from None
    if not isinstance(data, dict):
        raise LocalAIError(f"{name} sent an answer VoiceFlow Desk could not read.", "Local AI error")
    return data


def list_models(config: LocalAIConfig) -> list[str]:
    """Names of the models installed in the local AI program."""
    if config.provider == "ollama":
        data = _request(config, "GET", "/api/tags", timeout=10)
        names = [str(model.get("name") or model.get("model") or "") for model in data.get("models") or []]
    else:
        data = _request(config, "GET", "/models", timeout=10)
        names = [str(model.get("id") or "") for model in data.get("data") or []]
    return sorted({name for name in names if name})


def chat(config: LocalAIConfig, system: str, text: str, temperature: float, timeout: float = 120) -> str:
    messages = [{"role": "system", "content": system}, {"role": "user", "content": text}]
    model = config.model or DEFAULT_MODEL
    if config.provider == "ollama":
        data = _request(config, "POST", "/api/chat", timeout, json={
            "model": model, "messages": messages, "stream": False, "options": {"temperature": temperature},
        })
        content = (data.get("message") or {}).get("content") or ""
    else:
        data = _request(config, "POST", "/chat/completions", timeout, json={
            "model": model, "messages": messages, "temperature": temperature, "stream": False,
        })
        choices = data.get("choices") or [{}]
        content = ((choices[0] or {}).get("message") or {}).get("content") or ""
    return THINK_BLOCK.sub("", str(content)).strip()
