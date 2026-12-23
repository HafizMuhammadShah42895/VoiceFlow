# Changelog

## 3.3.0 (unreleased)

- Added the getting-started YouTube guide to the homepage and Help, with a direct
  video link in the desktop app’s How to Use page.

- Replaced the old logo with a shared scalable mint V/flow mark across the website,
  dashboard, Mini Mode, tray, launchers and native packaging assets. Added Windows
  icon sizes, a macOS ICNS, favicons and consistent social sharing artwork.
- Redesigned the public website and desktop dashboard with graphite surfaces,
  mint accents, clearer hierarchy, responsive layouts and restrained motion.
- Added an interactive website preview for dictation, AI Polish and Smart Reply,
  with finite animations and reduced-motion support. It uses illustrative text.
- Refined Home, History, settings, onboarding and Mini Mode. Mini Mode now follows
  the saved theme and accent; the dashboard no longer requests external fonts.
- Highlighted the developer portfolio, public email, LinkedIn, GitHub profile,
  MapToLeads and InvitesYou across the website.

- Added Windows, Linux and Apple Silicon Mac download/setup paths, with clear
  distinctions between portable downloads, developer tools and desktop permissions.
- Added a rootless Debian/Ubuntu package build and CI artifact with runtime
  dependencies and an application-menu entry; no automatic keyboard permission grants.
- Website offers the Debian installer only after it exists in the stable release,
  and documents the legacy Mac executable as well as the newer app bundle.
- Added copyable setup commands, deep links into troubleshooting and guide-video
  publishing instructions. No release has been triggered by these changes.

- Restored personal Groq API keys for speech and all AI writing features.
- Removed paid activation, account usage checks, upgrade prompts and checkout links.
- Added a direct Save key button and clear free/local setup guidance.
- Kept Local AI model discovery/testing, the new dashboard, history, profiles,
  recovery, snippets, password-field protection and other usability improvements.
- Preserved the published v3.2.2 GNOME Wayland clipboard and autostart fixes.
- Added macOS foreground-app detection, login startup, native recording indicator,
  menu-bar integration and application-bundle packaging. Real Mac validation remains required.
- Updated public website source, privacy information and free-release configuration checks.
- Fixed fresh-install Local Whisper failures by constraining PyAV below version 19;
  added a regression test that decodes a real WAV with the installed dependencies.
- No website deployment or new public binaries have been published by this change.

## 3.2.2

- Fixed dictation pasting on GNOME Wayland and refreshed moved-binary autostart entries.

## 3.2.1

- See the GitHub release notes.
