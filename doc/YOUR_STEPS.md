# Free-release validation

The paid launch plan is deferred. All desktop features use personal Groq keys or
local engines; no VoiceFlow account, checkout or hosted payment server is required.

Before publishing new downloads, test an installed build on Windows, Linux and a
borrowed Mac: first launch, microphone permission, shortcuts, dictation/paste,
AI Polish, selection rewrite, Smart Reply, file transcription, history/retry,
key save/remove across restarts, local engines and startup behavior.

Test Linux X11 and your Wayland desktop separately. GNOME/KDE Wayland still limit
foreground-app detection; the app explains those OS limits. Test the actual Mac
CPU architecture you distribute and confirm permissions, the HUD and menu bar.

Automated checks: `python -m unittest discover -s tests -v`,
`node --check static/js/app.js`, and `python scripts/check_launch_ready.py`.
These checks do not certify microphone/hotkey behavior on another operating system.

Website redesign and the video link are deferred. Website source changes remain
local until published. Existing public downloads still contain their previous build.
