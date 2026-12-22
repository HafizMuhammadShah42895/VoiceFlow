# VoiceFlow testing — 23 December 2026

Status: Source is pushed to GitHub. Native automated tests and packaging passed
on Windows, Linux and macOS. Hands-on microphone, shortcut and paste testing on
each desktop remains incomplete.

## GitHub verification completed after the local checks

Code commit: `0cfe1b5b24457425f58b8a61db8ca5c792c2b015` on `main`.
[Build and test run](https://github.com/HafizMuhammadShah42895/VoiceFlow/actions/runs/51173545227).

| Platform | Automated tests | Packaging |
| --- | --- | --- |
| Windows runner | 113 ran, OK, one Linux-only test skipped | Executable and Inno Setup installer produced |
| Ubuntu 22.04 x86-64 | 113 ran, OK | Single-file Linux executable produced |
| macOS 26 arm64 | 113 ran, OK, one Linux-only test skipped | Application bundle and ZIP produced |

The first Linux build failed because PyQt5 5.15.12 reported a nonexistent
`bin/plugins` directory. Pinning PyQt5 to 5.15.11 restored the correct plugin
path and the build passed. The workflow now checks that path before packaging.
Linux builds use Ubuntu 22.04 to avoid imposing the newest runner's glibc baseline.

GitHub access works through the laptop's saved Git credentials. The main update
and Linux fix are pushed, and GitHub Pages deployed the website changes. No
version tag or new stable release was published: the website's latest-release
download still points to v3.2.2. Use this run's `VoiceFlow-Linux` artifact to test
the new code; GitHub requires sign-in to download Actions artifacts.

These checks validate automated behavior and packaging. They do not certify a
physical microphone, desktop permissions, global shortcuts, cross-app paste,
Intel Macs or every Linux distribution. The local checks and initial obstacles
below record the earlier phase of this session.

## Windows checks completed

Host: Windows 11, Python 3.13.1. Tests used isolated settings/history and no saved
user API keys. The already installed VoiceFlow was kept separate from the source
under test; the source app used port 5091 and a separate single-instance mutex.

- Regression suite: 113 tests ran, OK, one Linux evdev-only test skipped.
- Real source app: opened in the native pywebview window, connected the audio
  stream and registered the keyboard listener. This confirms initialization,
  not spoken-word accuracy through the physical microphone or every shortcut.
- Browser smoke: onboarding, key save/remove, cloud-engine selection, AI toggle,
  navigation and the 600px layout passed, without JavaScript errors or account requests.
- Offline local speech: a synthetic Windows speech WAV was transcribed with the
  cached Faster-Whisper base model. Expected and actual text:
  “Voice flow testing. Please send the meeting notes tomorrow morning.”
- The running app's file-upload route returned the same transcription.
- Cloud speech without an API key returned the expected setup error; no cloud
  provider request or user API key was used.
- Recovery: a synthetic interrupted recording was saved in the isolated history,
  retried through the running app, transcribed successfully and marked completed.
  Failed file uploads correctly have no Retry audio; users must upload them again.
- Dependency consistency, dashboard JavaScript syntax, website local links,
  free-release configuration checks and git whitespace checks passed.

Evidence is kept locally under `scratch/native-testing/`:
`windows-tests.log`, `local-speech-result.json`, `running-app-results.json`,
`app-output.log`, and `windows-build.log`. Browser checks can be repeated with
the existing `scratch/verify_free_ui.py` helper.

## Failure found and fixed

The installed Faster-Whisper 1.2.1 calls PyAV with `metadata_errors`. PyAV 19
removed that argument, causing local file transcription to fail on fresh installs.
`requirements.txt` now requires `av>=11,<19`; the tested environment uses PyAV
18.1.1. The new `tests/test_audio_decode.py` exercises real WAV decoding and
resampling without a network connection or speech-model download.

The real transcription failed before this change and passed afterward.
Upstream report: <https://github.com/SYSTRAN/faster-whisper/issues/1589>.

## Initial local checks that did not complete

| Check | Result and reason |
| --- | --- |
| New Windows executable/installer | Incomplete. PyInstaller reached dependency collection, but the C: drive ran out of space. Existing `dist/` release files were not overwritten. |
| Linux regression suite | Not run to completion. The temporary Linux dependency image built, but containers could not start successfully after the disk-space failure. There is no Linux test-pass result. |
| Linux desktop microphone, shortcuts and paste | Not tested. No normal Linux desktop installation is connected. A container would not certify those desktop integrations. |
| macOS build and tests | Not run. No Mac is connected and GitHub authentication is unavailable. Windows mock tests do not replace native Mac testing. |
| Real Groq cloud speech/AI | Not tested against the live provider. Direct routing and error handling have mocked regression tests; user API keys were not accessed. |
| Physical microphone dictation, all global shortcuts and cross-app paste | Still needs a focused device test. Initialization and synthetic file transcription passed, but these are separate checks. |

## Test environment and cleanup

Docker is a test-only Linux environment; VoiceFlow has no Docker requirement.
Docker Desktop was initially stopped. It was started for this attempt, then its
desktop processes were stopped after normal shutdown timed out. The Linux VM
termination request also stalled. The test image `voiceflow-test:20261223` and
its build cache could not be confirmed removed because the Docker engine stopped
responding. Unrelated Docker images, containers and volumes were not pruned.

Generated Python bytecode caches and the two verified cached PyAV wheel downloads
were removed to recover some space. The isolated test app was stopped; the
pre-existing installed VoiceFlow was not terminated. Free C: space remained very
low (about 87 MB at the last measurement). More free space is needed before retrying
builds or Linux tests. Do not delete Docker's virtual disk: it contains other projects.

## Remaining device checks

On Linux, extract the new `VoiceFlow-Linux` artifact, then run `chmod +x VoiceFlow`
and `./VoiceFlow` from the extracted folder. Follow any Linux setup notice, then
add a personal Groq key or configure local AI in Settings. Docker is not needed.

Finish microphone, permissions, shortcut and cross-app paste testing on Windows,
the user's Linux desktop, and a borrowed Mac before publishing a stable release.
