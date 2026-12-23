# Desktop installers

Build each OS on that OS. The tag workflow publishes releases; ordinary pushes
only build/test artifacts. Keep the portable Linux binary available for users
outside the Debian family.

## Ubuntu / Debian

After `python build.py`, run:

```bash
python scripts/package_linux.py
dpkg-deb --info dist/VoiceFlow_Linux_amd64.deb
dpkg-deb --contents dist/VoiceFlow_Linux_amd64.deb
```

The packager reads the ELF architecture, `APP_VERSION`, and the actual glibc
requirements of the executable and its bundled native libraries. A build on a
newer Linux host is not labelled compatible with an older one. It stages the app in
`/opt/voiceflow`, installs an application-menu entry and declares desktop runtime
dependencies, including xclip. It needs no root privileges to build. There are
no post-install scripts, input-group changes or automatic permission grants.
Users install through their graphical package installer or
`sudo apt install ./VoiceFlow_Linux_amd64.deb` and launch VoiceFlow Desk normally.
Uninstall with the package manager; personal settings/history remain in the home
directory. The separate Wayland input step remains an explicit user decision.

CI builds on Ubuntu 22.04 x86-64. Other architectures can be labelled from their
ELF header but require a native build and device testing before release. Run a
clean-machine package install/start/uninstall check on supported distributions.

The website detects the exact `.deb` asset in the latest stable release before
offering it. Until that asset is published, its Linux button keeps downloading
the existing portable executable. Test the normal fallback too.

## macOS

`python build.py` uses `voiceflow_macos.spec` and creates `dist/VoiceFlow Desk.app`.
CI uses `ditto --keepParent` to preserve the app bundle inside
`VoiceFlow_Mac.zip`. Keep microphone metadata and native permissions support.
Signing/notarization, minimum OS support and borrowed-Mac validation remain
release checks. CI currently targets Apple Silicon, not universal Intel/arm64.

The published v3.2.2 ZIP was inspected: it contains only an arm64 executable
called `VoiceFlow Desk`, with no `.app` bundle. The website explains this legacy
layout separately rather than telling users to drag a nonexistent app to
Applications. Publish the new native bundle only after Mac validation.

## Windows

Build with `python build.py`, then compile `VoiceFlow.iss` with Inno Setup.
`scripts/sign_release.ps1` documents the existing signing workflow. Signing and
reputation affect Windows download warnings; do not instruct users to disable
SmartScreen or antivirus globally.

## Before publishing

Verify native tests, package architecture/version, runtime dependencies and
actual installation/permissions on each OS. Keep `APP_VERSION` and Inno Setup
in sync. A tag publishes a stable/latest release, so do not push one just to
test packaging. The site downloads latest-release assets, not CI artifacts.
