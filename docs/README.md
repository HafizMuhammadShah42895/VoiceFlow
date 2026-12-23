# Website and guide video

The private owner dashboard is a separate Cloudflare Worker in [`../admin/`](../admin/README.md).
Its credentials and email submissions never belong in this public site. The
optional Tally download form is implemented in `downloads.js`, disabled in
`site-config.js` until the draft form is published and tested. See the dashboard
README for the exact form fields and activation steps. The public analytics beacon
token is configured; statistics begin when the website changes are deployed.

This folder is the public GitHub Pages website. Keep it in the app repository.
Preview from the repository root:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open http://127.0.0.1:8000/. Check desktop/mobile, the three downloads, each
platform guide and the optional video before publishing through the existing
GitHub Pages branch. Do not upload app environments or MP4 exports here.

## Downloads

Stable downloads use `releases/latest/download/`. Windows uses
`VoiceFlow_Setup.exe`, Mac `VoiceFlow_Mac.zip`, and portable Linux `VoiceFlow_Linux`.
The site checks public latest-release metadata and offers
`VoiceFlow_Linux_amd64.deb` only when that exact stable asset is present. An API
failure, draft/prerelease or missing asset retains the portable link. Installing
this source change does not publish a new executable or installer release.

Mac remains labelled Apple Silicon preview. The v3.2.2 archive contains only a
standalone arm64 program; newer builds produce `VoiceFlow.app`. Preserve both
sets of instructions until the legacy archive is no longer a supported download.

## Contact and developer links

Public support email: `hafiz.muhammad.dev1@gmail.com`. Keep `supportEmail` in
`site-config.js` and the HTML `data-support-email` links in sync so email works
with JavaScript disabled too.

The portfolio is highlighted in the main navigation, home-page introduction,
developer section and shared footer. LinkedIn, the developer's GitHub profile and both other products
are direct links, separate from the VoiceFlow Desk source repository and bug tracker.
Their destinations were read from the supplied portfolio on 23 December 2026:

- Portfolio: https://hafizmuhammadshah42895.github.io/hafizmuhammad.dev/
- LinkedIn: https://www.linkedin.com/in/hafiz-muhammad-779399247
- GitHub profile: https://github.com/HafizMuhammadShah42895
- MapToLeads: https://maptoleads.app/
- InvitesYou: https://invitesyou.me/

No WhatsApp number is configured. External links use normal anchors, so the
developer links and product cards also work without JavaScript.

## YouTube guide

The getting-started guide is https://youtu.be/f1uw-dvn6tA. Its video ID is set in
`site-config.js`, enabling the player on the homepage and Help. The hero and
desktop app’s How to Use page also link directly to it. No API key or backend
is required.

To replace the guide later:

1. Review the video against the current app and installation instructions first.
2. In YouTube Studio choose **Create → Upload videos**, then select the full
   guide from the separate `VoiceFlow-Video/exports/` folder.
3. Wait for HD processing. Use **Public** for a searchable channel video or
   **Unlisted** if it should mainly be watched from the website. Anyone with an
   unlisted link can watch and share it; do not choose Private for a public guide.
4. Keep **Allow embedding** enabled. Set the actual audience accurately.
5. Paste the resulting full watch/share URL (or video ID) into `youtubeVideoId`
   in `site-config.js`. Keep the hero and app links in sync with it.
6. Preview, then publish the website change through GitHub Pages. Verify the
   player and its **Watch on YouTube** fallback on desktop and mobile.

The player uses YouTube's privacy-enhanced domain, lazy loading and no autoplay.
It still contacts YouTube when loaded. Captions can be added in YouTube Studio.
The full video URL is configuration, not a secret.

Official instructions:

- [Upload videos](https://support.google.com/youtube/answer/57407)
- [Public, private and unlisted](https://support.google.com/youtube/answer/157177)
- [Embedding and privacy-enhanced mode](https://support.google.com/youtube/answer/171780)

YouTube is the simplest option for the current website. An externally hosted MP4
with an HTML video player is another option, but needs a separate video host and
bandwidth management. Keep the original MP4s out of the public app repository;
they are not website source. No channel creation or upload is part of this change.

## Visual system and motion

The website and app share the new mint V/flow logo. Navigation, footer and favicon
use `assets/voiceflow-icon.svg`; social previews use `assets/voiceflow-social.png`.
See `../doc/BRANDING.md` for the master files and export commands.

The site uses one shared stylesheet: deep graphite, mint accents, fine borders and
large, clear headings. The home page has an illustrative interactive preview for
Dictate, AI Polish and Smart Reply. It uses fixed example text and never opens a
microphone or sends provider requests. Controls are progressively enhanced; with
JavaScript disabled visitors still see the example, downloads, guides and links.

Section entrances run once. The waveform runs for under three seconds when a
visitor chooses a demo or presses Replay. Motion stops when the tab is hidden,
and `prefers-reduced-motion` disables visual animation. There is no animation
framework, autoplay carousel, scroll hijacking or continuous background effect.

For future edits, verify the home/help/privacy/terms pages down to 320px wide,
keyboard menu and links, all three platform downloads, the conditional Debian
installer, deep links, copy commands, and optional video configuration. The
actual desktop UI stays in `templates/` and `static/`, with its light/dark/system
and accent preferences preserved.
