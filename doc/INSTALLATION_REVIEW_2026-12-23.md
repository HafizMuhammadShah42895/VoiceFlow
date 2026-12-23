# Installation review — 23 December 2026

The website now has direct Windows, Linux and Mac downloads, with a setup guide
beside each. Mac is clearly marked as an Apple Silicon preview. The new Debian
package builder removes the portable-file permission step and lets the package
manager install ordinary desktop dependencies. It does not grant keyboard-device
permissions or run the GUI as root.

## Why Linux commands appeared

| Situation | What is actually needed |
| --- | --- |
| Developing from Python source | A venv, compiler, development headers and Python packages; these are not end-user download requirements. |
| Downloading the portable executable | Linux's execute permission is lost during browser download. Set it in file Properties, or run `chmod u+x` once. The Debian installer preserves the executable mode. |
| Clipboard integration | xclip on GNOME/X11; wl-clipboard on other Wayland desktops. There is a fallback, but the helper is more reliable. The Debian package declares these dependencies. |
| Global shortcuts/typing on Wayland | An explicit keyboard/uinput permission decision, followed by logout/login when group membership changes. The guide explains that input-group members can read keyboard devices. Skip this on X11. |
| An incompatible Linux distribution | A compatible native build is needed. Installing Python headers or replacing system glibc is not a solution. |

The existing public Linux executable was inspected directly, without replacing
the user's working installation. It includes Python, PortAudio, Tk, Qt and evdev,
but not an xclip executable. A temporary copy reproduced the expected permission
error when its execute bit was removed; the original file was unchanged.

Scanning the public v3.2.2 executable and its bundled ELF libraries found a glibc
**2.39** requirement. That workflow used `ubuntu-latest`, so the website must not
claim that old download supports Ubuntu 22.04. The guide now uses Ubuntu 24.04+
for the current portable release. The newer source CI already uses Ubuntu 22.04
to establish an older build baseline.

## Installer preparation

`scripts/package_linux.py` uses the actual ELF architecture, source version and
glibc requirements of the executable and bundled libraries. It produces
`VoiceFlow_Linux_amd64.deb` for this x86-64 build, with a launcher, square icon,
license notices and runtime dependencies. No compiler/Python development
dependency is imposed on users. There are no permission-changing maintainer
scripts. A packaged installation uses its package-owned launcher rather than
creating a duplicate user launcher.

A real local source build and package build succeeded. `dpkg-deb` inspection and
`apt-get -s install` succeeded without installing over the working app. This
Ubuntu 24.04 local build correctly declares glibc **2.39**; it is not an Ubuntu
22.04 release artifact. Native CI must build and validate the intended baseline
before release. Actual clean-machine installation/start/uninstall remains a
release check.

CI now uploads the Debian artifact and includes it in tag-triggered releases.
The site checks stable-release asset metadata before offering it: until it is
published, the Linux link continues to serve the existing portable file. API
failure/rate limiting also keeps that fallback. A source push does not create
a new public installer; release publishing remains tag-only.

## Mac findings

Downloaded and inspected the actual v3.2.2 `VoiceFlow_Mac.zip`: its only file is
`VoiceFlow`, an arm64 Mach-O executable. It contains no `.app` bundle. The guide
therefore covers both that older archive and newer `VoiceFlow.app` archives,
including normal per-app Gatekeeper approval and microphone/accessibility
permissions. It does not tell users to disable macOS security globally.

The source already builds a native `.app` bundle. Apple Silicon/Intel coverage,
minimum OS support, signing/notarization and actual Mac testing remain release
work. Adding a download button is not evidence of complete Mac compatibility.

## Verification

- 115 app regression tests passed, including portable versus package-owned
  desktop launcher behavior. Tests isolate settings/history and provider keys.
- Seven launch-readiness checks pass, including all three platform downloads
  and their setup-guide links. App/site JavaScript syntax checks pass.
- Browser checks cover four pages at 1440, 768, 390 and 320px, platform links,
  command copy matching the app's Wayland commands, and direct troubleshooting
  anchors that open the relevant details.
- Six installer states were checked: available, absent, wrong architecture,
  draft, prerelease and rate-limited. Only the available stable amd64 asset is
  offered as an installer.
- The optional video stays hidden without a real URL. Configured home/help
  players and Watch on YouTube fallbacks were tested using intercepted network
  fixtures, not an invented public tutorial. No-JavaScript downloads still work.
- Local desktop/mobile screenshots were reviewed. No new physical microphone,
  Windows or Mac device testing is claimed by these checks.

The app remains free, with personal Groq keys or local engines. Windows/macOS
behavior and the published GNOME clipboard fix remain intact. The user's working
download, settings, history and original video exports were preserved.

## Publishing the video and website

The easiest video route is to upload the reviewed full guide to YouTube as
Public or Unlisted with embedding allowed, then put its actual URL into
`docs/site-config.js` → `youtubeVideoId`. Both home/help pages are already wired
up. No API key or backend is required. See `docs/README.md` for the steps and
official YouTube documentation. Externally hosted MP4 playback is an alternative
but needs its own hosting/bandwidth; do not commit exports into the app repository.

At review time public downloads were still v3.2.2, and GitHub write authentication
was unavailable on this Linux checkout. The changes were prepared locally;
publication requires a GitHub connection/sign-in. No stable tag or release was
triggered by this work.
