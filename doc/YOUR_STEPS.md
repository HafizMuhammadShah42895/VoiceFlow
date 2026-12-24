# Free-release validation

The paid launch plan is deferred. All desktop features use personal Groq keys or
local engines; no VoiceFlow account, checkout or hosted payment server is required.

Before launch, test an installed build on Windows and Linux: first launch,
microphone permission, shortcuts, dictation/paste,
AI Polish, selection rewrite, Smart Reply, file transcription, history/retry,
key save/remove across restarts, local engines and startup behavior.

Test Linux X11 and your Wayland desktop separately. GNOME/KDE Wayland still limit
foreground-app detection; the app explains those OS limits. The owner has deferred
Mac device testing. Keep Mac labelled as an Apple Silicon preview. When a Mac is
available, test its actual CPU architecture, permissions, HUD and menu bar before
claiming Mac compatibility has been validated.

Automated checks: `python -m unittest discover -s tests -v`,
`node --check static/js/app.js`, and `python scripts/check_launch_ready.py`.
These checks do not certify microphone/hotkey behavior on another operating system.

The website redesign, VoiceFlow Desk branding and the supplied YouTube link are
already live. The download email form is enabled for Windows, Linux and macOS.
It records download requests, not completed installations or marketing consent.

The private dashboard's password login, root-page routing and sign-out checks
are complete. The owner confirmed both visitor statistics and email requests
are connected. Preserve the working provider and sign-in secrets; keep their
values out of Git. See [the dashboard guide](../admin/README.md).

Current source is version 3.3.0. Source pushes do not replace public installers;
the last verified published downloads were v3.2.2. The next release notes are
prepared in [RELEASE_NOTES.md](../RELEASE_NOTES.md). Use native CI builds for the
public packages; a build made on a newer Linux computer can need newer libraries.

The owner authorized pushing the reviewed source and website changes. Installer
publication is a separate step: finish Windows/Linux device testing and obtain
explicit release approval before publishing a version tag. Keep Mac labelled
as a preview until its deferred device testing is completed.
