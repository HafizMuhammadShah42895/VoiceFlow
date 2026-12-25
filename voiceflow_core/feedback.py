"""Safe, quiet dashboard guidance for issues raised by background actions."""


def friendly_issue(message: str) -> str:
    """Return fixed copy only: never expose a provider response or user content."""
    text = str(message).casefold()
    if "key" in text:
        return "Check your Groq key in Dictation settings, or choose a local speech or AI service."
    if "limit" in text or "429" in text:
        return "Your provider's usage limit was reached. Try later or use a local service."
    if "speech model" in text or "whisper" in text:
        return "The local speech model could not run. Check your connection for the first download, then try again."
    if "paste" in text or "copy" in text:
        return "The text could not be inserted. Check History for a saved transcript and review your app permissions."
    if "undo" in text:
        return "The edit could not be undone automatically. Use Undo in the app where you were writing."
    if "local" in text or "ollama" in text or "model" in text:
        return "Check that your local AI service is running and the selected model is installed."
    return "The last action could not finish. Check your connection and speech or AI settings. Saved recordings are in History."
