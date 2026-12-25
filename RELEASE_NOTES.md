# VoiceFlow Desk 3.3.0

VoiceFlow Desk is a free desktop app for dictation and AI-assisted writing.
No VoiceFlow account, activation key or subscription is required. Use your own
Groq key or supported local speech and AI services; provider limits and charges
remain separate.

## In this version

- Updated app and website design, VoiceFlow Desk naming and the shared VF logo.
- Dictation, AI Polish, VoiceEdit, Grammar Fix, Smart Reply, writing profiles,
  transcript history and audio-file transcription, without paid feature gates.
- Linux application-menu and dock integration with a stable application identity.
- Linux upgrades retire old app-owned launchers so existing pins open the new app.
- Softer recording sounds, an optional silent mode and consistent line icons in
  the recording indicator. Background troubleshooting stays in How to Use and
  History instead of interrupting dictation with error bubbles.
- Ubuntu/Debian installer packaging with declared desktop runtime dependencies.
- macOS app-bundle packaging with microphone permission metadata and Keychain
  support, distributed as an Apple Silicon preview.
- Installation guides for Windows, Linux and Mac, plus the product video.

The GNOME clipboard fixes remain included. Existing settings and history keep
their compatible storage locations, and repository URLs and download filenames
retain `VoiceFlow`.

## Downloads and setup

- Windows: `VoiceFlow_Setup.exe`.
- Ubuntu/Debian on Intel/AMD 64-bit: `VoiceFlow_Linux_amd64.deb`.
- Linux portable executable on Intel/AMD 64-bit: `VoiceFlow_Linux`.
- macOS Apple Silicon preview: `VoiceFlow_Mac.zip`.

[Installation and troubleshooting](https://hafizmuhammadshah42895.github.io/VoiceFlow/help.html)
explain runtime requirements, operating-system approval and permissions.
The packaged app does not require a Python development environment or a compiler.

## Platform limits

- Mac remains a preview pending hands-on validation. An Intel Mac build is not
  supplied. Automated builds do not certify microphone, permissions or shortcuts.
- GNOME/KDE Wayland limits focused-app detection, per-app profiles, VoiceEdit and
  automatic terminal paste. Global input permissions require explicit user setup.
- Local speech models need an initial download. Local AI needs a compatible
  service and suitable hardware. Cloud features send the relevant audio or text
  to the selected provider using the user's credentials.
- A submitted website email records a download request. It does not create an
  app account, verify ownership of the email or subscribe anyone to marketing.

Questions or suggestions: hafiz.muhammad.dev1@gmail.com.
