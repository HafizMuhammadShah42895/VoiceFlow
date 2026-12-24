# VoiceFlow Desk

VoiceFlow Desk is a free desktop dictation app for Windows, Linux and macOS that turns speech into text in any
application. Hold the global dictation shortcut, speak, and release to paste the
transcript into the focused app.

## Version 3.3.0 (updated source; testing in progress)

- Global push-to-talk dictation (default: **Alt + Shift**)
- Local Faster-Whisper or Cloud Whisper transcription with your own Groq API key
- Every AI feature (AI Polish, Voice Edit, Grammar fix, Smart Reply and presets) works
  with the same personal Groq key, or with Local AI (Ollama, LM Studio and compatible servers).
- No VoiceFlow Desk account, subscription, activation key or paid feature gates. Provider limits
  and any provider charges apply to your own account.
- Optional AI Polish with filler, repetition, stutter, and false-start cleanup
- Context-aware replies based on explicitly copied clipboard text
- Custom highlight-and-rewrite presets with validated global shortcuts
- Voice edit: select text, hold the dictation shortcut, and speak an instruction
  (skipped in terminals, code editors, and Excel, where copying has side effects)
- Searchable local transcript history with Copy and Delete controls
- Crash recovery with Retry for interrupted recordings
- Writing styles, deterministic word replacements, and reusable voice snippets
- Writing profiles per app: give Slack, Outlook, Chrome, etc. their own style,
  AI Polish on/off, and instructions (pick apps from the ones currently open)
- Learning from corrections: fix a transcript in History and VoiceFlow Desk offers to
  save the change as a word replacement (e.g. "docker compose" → "docker-compose")
- Configurable history retention and one-click local-history deletion
- Groq keys stored in the operating-system credential store when available (local-settings fallback)
- Dictation and AI edits are skipped in standard Windows password fields
- File transcription and a compact mini window
- First-run onboarding and selectable text throughout the app

History is stored in `~/.voiceflow/voiceflow.db`. Temporary recovery audio is
kept only when a recording fails or the app is interrupted, then removed after
a successful retry or when its history item is deleted.

## Install the app

Use a ready-made download; Python, pip, Node.js, Docker and development headers
are not needed for the packaged apps.

- [Windows download and setup](https://hafizmuhammadshah42895.github.io/VoiceFlow/help.html#windows)
- [Linux download and setup](https://hafizmuhammadshah42895.github.io/VoiceFlow/help.html#linux)
- [Mac download and setup (Apple Silicon preview)](https://hafizmuhammadshah42895.github.io/VoiceFlow/help.html#macos)

The public downloads follow the latest release, which can be older than this
source. See the platform guide for launch permissions and compatibility.

[Watch the getting-started video](https://youtu.be/f1uw-dvn6tA) for installation, speech setup and feature demonstrations.

## Run locally (developers)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

The desktop window opens automatically. The local dashboard is served only on
`127.0.0.1:5000`. Every API request must carry a random token that is generated
at each launch and embedded in the dashboard page, and requests with any other
`Host` header are refused, so web pages open in your browser cannot call the
local API.

## Free setup

1. Open **Settings → Dictation**, paste a key from [Groq](https://console.groq.com/keys),
   and click **Save key**. The same key enables speech and every AI writing feature.
2. Choose **Cloud Whisper** for cloud speech, or **Local Whisper** to process speech locally.
3. In **Settings → AI & Writing**, leave **Use Local AI** off to use Groq. Enable AI Polish
   if you want every dictation cleaned up. Apply your settings.

For local AI, install Ollama or an OpenAI-compatible local server such as LM Studio,
download a model, enable **Use Local AI**, then use **Find models** and **Test**.
Local AI takes priority for writing features. Only this computer or LAN server addresses
are accepted in Local AI settings. Direct cloud integration currently supports Groq;
ChatGPT/Claude/Gemini subscriptions or their API keys are not Groq keys.

VoiceFlow Desk has no paid service dependency. The separate `voiceflow-cloud` repository is
retained for historical work and is not used by this desktop app.

Run `python scripts/check_launch_ready.py` to check local release configuration and
website links. Passing it does not replace real-device testing.

On Linux/macOS, activate the source environment with `source .venv/bin/activate`.
For source installs, install PortAudio first (`brew install portaudio` on macOS;
`sudo apt install portaudio19-dev python3-tk` on Debian/Ubuntu).

## macOS setup and build

Allow microphone access and enable VoiceFlow Desk under **System Settings → Privacy & Security →
Accessibility** and **Input Monitoring** if prompted, then restart it. Source runs may
show Python or Terminal as the permission target. These permissions enable recording,
global shortcuts and pasting; no VoiceFlow Desk account is required.

`python build.py` on a Mac creates `dist/VoiceFlow Desk.app`, including microphone permission
metadata, Keychain support, a Cocoa recording indicator and menu-bar integration.
CI packages the app as `VoiceFlow_Mac.zip`. The build targets the runner's CPU architecture;
it is not a universal Intel/Apple Silicon binary. Mac remains a preview until
hands-on microphone, permissions and shortcut testing is completed.

## Linux setup

VoiceFlow Desk supports X11 with the system dependencies and a clipboard helper installed. On **Wayland** (the default on Ubuntu,
Fedora and most new distros), apps are not allowed to see keys typed into other
apps or to send keys to them, so VoiceFlow Desk uses the Linux input devices instead.
Run this once, then log out and back in:

```bash
sudo usermod -aG input $USER
echo 'KERNEL=="uinput", GROUP="input", MODE="0660", OPTIONS+="static_node=uinput"' | sudo tee /etc/udev/rules.d/99-voiceflow-uinput.rules
echo uinput | sudo tee /etc/modules-load.d/voiceflow-uinput.conf
sudo modprobe uinput && sudo udevadm control --reload-rules && sudo udevadm trigger
```

The dashboard shows these commands (with a Copy button) whenever the setup is
missing. Being in the `input` group lets your user's programs read keyboard
input, which is what makes global shortcuts possible on Wayland.

Install `xclip` on GNOME Wayland or X11 (`sudo apt install xclip`). On KDE,
Sway or Hyprland Wayland, install `wl-clipboard`. On GNOME, VoiceFlow Desk uses
the X11 clipboard because `wl-copy` can take focus from the app you are dictating
into. The GNOME clipboard fix from v3.2.2 is preserved.

What works where:

| Feature | X11 | Wayland: Sway / Hyprland | Wayland: GNOME / KDE |
|---|---|---|---|
| Shortcuts, dictation, pasting | ✅ | ✅ (after setup) | ✅ (after setup) |
| Pasting into terminals (Ctrl+Shift+V) | ✅ | ✅ | ❌ terminal not detectable; paste manually |
| Writing profiles, app-aware formatting, voice edit | ✅ | ✅ | ❌ the focused app cannot be detected |

On desktops without a tray icon (e.g. GNOME), closing the window minimizes it;
launching VoiceFlow Desk again brings the running window back.

## Test

```powershell
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
python -m compileall -q app.py dictation_agent.py voiceflow_core build.py
node --check static\js\app.js
```

## Build for Windows

```powershell
python build.py
```

This creates `dist\VoiceFlow.exe`. With Inno Setup 6 installed, create the
installer with:

```powershell
ISCC.exe VoiceFlow.iss
```

The resulting installer is `dist\VoiceFlow_Setup.exe`.

**Signed release** (shows your name instead of "Unknown publisher"): with a code-signing
certificate installed (for example Certum with SimplySign Desktop), run

```powershell
powershell -ExecutionPolicy Bypass -File scripts\sign_release.ps1 -CertName "Your Certificate Name"
```

It runs the launch check and the tests, builds, signs `VoiceFlow.exe`, builds a signed
installer and uninstaller, verifies the signatures, and writes `dist\SHA256SUMS.txt`.

## Release

Pushes and pull requests only build and test. To publish a release:

1. Bump `APP_VERSION` in `voiceflow_core/version.py` and `AppVersion` in
   `VoiceFlow.iss` to the same value.
2. Commit, then tag and push: `git tag v3.3.0 && git push origin v3.3.0`.
3. For a signed Windows installer, run `scripts\sign_release.ps1` and replace the release's
   `VoiceFlow_Setup.exe` with the signed one (same file name, so download links keep working).

CI refuses to release if the tag does not match `APP_VERSION`, which keeps the
in-app update check accurate.

## Privacy notes

- Local Whisper processes recordings on this computer; the model downloads on first use.
- Selecting Cloud Whisper sends audio directly to Groq using your own key.
- AI features send the relevant text to Groq or the chosen local/LAN AI server.
- Smart Reply uses clipboard text as context. Voice Edit and presets use selected text.
- History and recovery audio stay local and can be cleared in History.
- Groq keys use the OS credential store when available, with a local-settings fallback.
  Optional local-server keys are saved in settings. Do not share configuration files.

## License

VoiceFlow Desk is free and open-source software under the [MIT License](LICENSE).
Bundled third-party packages keep their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
