# VoiceFlow Desk identity

The shared mark combines a rounded V with two writing lines. Use the same mark
for the website, desktop app, tray, installers and channel artwork. Keep the
product name written as **VoiceFlow Desk**.

## Source and exports

- `static/img/voiceflow-icon.svg`: editable square icon, with graphite background.
- `static/img/voiceflow-mark.svg`: editable transparent mint mark.
- Matching PNG masters are 1024 × 1024, with transparent outer corners.
- `docs/assets/voiceflow-icon.svg`: website navigation, footer and favicon.
- `docs/assets/favicon.ico`: fallback favicon; `voiceflow-icon.png`: touch icon.
- `docs/assets/voiceflow-social.png`: 1200 × 630 social sharing artwork.
- `app.ico` and `static/img/logo_icon.ico`: Windows icons, with 16, 24, 32, 48,
  64, 128 and 256 pixel variants.
- `static/img/voiceflow.icns`: macOS app-bundle icon, selected by the Mac spec.

Older PNG/JPG filenames remain as compatibility exports. They now contain the
new mark. In particular, `logo_final.png` is square, suitable for the native
window, tray and Linux application-menu shortcut; `logo_transparent.png` supplies
the Debian package icon. Do not restore the old wide image under these names.

## Re-export

From the repository root, with the development environment active:

```bash
# After changing SVG geometry/colors; requires the Linux PyQt5 dependency.
python icon_gen.py --render-svg

# Regenerate native icons and compatibility copies from committed PNG masters.
# Requires only Pillow and works across platforms.
python icon_gen.py
```

Commit both SVGs and the generated exports together. Native builds consume the
committed artwork; they do not require the optional SVG rendering step.

The mark uses mint `#8ff0cf`, with a subtle `#62dbb4` → `#bbffe4` gradient on the
square icon. The tile uses `#182b2d` → `#0d171e`. Prefer the dark tile on light
surfaces. Keep clear space around the mark; do not stretch, rotate or add text
inside the small icon. Keep text alongside it as real HTML where possible.

## Delivery limits

Source edits take effect in the local website/app preview. Public GitHub Pages
needs a deployment, and downloadable applications need fresh native builds and
a release. Existing installed executables retain their bundled icons until
updated. Operating systems and browsers may cache an old icon temporarily.

The separate video project uses the same SVG for editable logo elements. Old
screenshots and rendered MP4s contain baked-in imagery; they require deliberate
recapture/rendering. Original video exports are preserved.

## VoiceFlow Desk rename

The public product name is **VoiceFlow Desk**. Keep the existing VF symbol and
colours. Repository and website URLs, release asset filenames, the Linux desktop
ID/window class, macOS bundle ID, credential-store service, startup identifiers
and settings/history locations intentionally retain their original names. They
are compatibility identifiers, not product display names.

Do not rename those identifiers just to remove an old spelling: existing keys,
history, app updates and Linux dock pins depend on them. The Mac bundle is now
`VoiceFlow Desk.app`; its bundle identifier stays unchanged. Windows retains its
original installer AppId and installation directory for upgrades.
