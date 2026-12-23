"""Export the shared VoiceFlow Desk identity for web and native applications.

Run ``python icon_gen.py`` with Pillow installed to regenerate native icons and
compatibility filenames from the committed PNG masters. After editing the SVGs,
run ``python icon_gen.py --render-svg`` in the Linux development environment
(PyQt5 is used only for this optional vector rendering step).
"""

import argparse
from pathlib import Path
import shutil

from PIL import Image

ROOT = Path(__file__).resolve().parent
IMG = ROOT / "static/img"
DOCS = ROOT / "docs/assets"
ICO_SIZES = [(size, size) for size in (16, 24, 32, 48, 64, 128, 256)]


def render_svg(source, destination):
    from PyQt5.QtCore import Qt
    from PyQt5.QtGui import QImage, QPainter
    from PyQt5.QtSvg import QSvgRenderer

    renderer = QSvgRenderer(str(source))
    if not renderer.isValid():
        raise ValueError(f"Invalid SVG: {source}")
    image = QImage(1024, 1024, QImage.Format_ARGB32)
    image.fill(Qt.transparent)
    painter = QPainter(image)
    painter.setRenderHint(QPainter.Antialiasing)
    renderer.render(painter)
    painter.end()
    if not image.save(str(destination)):
        raise OSError(f"Could not write {destination}")


def generate_icons(render=False):
    if render:
        from PyQt5.QtGui import QGuiApplication
        qt_app = QGuiApplication.instance() or QGuiApplication(["voiceflow-brand", "-platform", "offscreen"])
        for name in ("voiceflow-icon", "voiceflow-mark"):
            render_svg(IMG / f"{name}.svg", IMG / f"{name}.png")
    icon = Image.open(IMG / "voiceflow-icon.png").convert("RGBA")
    mark = Image.open(IMG / "voiceflow-mark.png").convert("RGBA")
    if icon.size != (1024, 1024) or mark.size != (1024, 1024):
        raise ValueError("PNG masters must be 1024 × 1024")
    square = icon.resize((512, 512), Image.Resampling.LANCZOS)

    # Preserve historical filenames used by native launchers and older links.
    # All now contain the same square identity, never a wide wordmark.
    for folder in (IMG, DOCS):
        folder.mkdir(parents=True, exist_ok=True)
        for name in ("logo.png", "logo_final.png", "logo_cropped.png", "logo_transparent.png"):
            square.save(folder / name)
        jpeg = Image.new("RGB", square.size, "#101b22")
        jpeg.paste(square, mask=square.getchannel("A"))
        jpeg.save(folder / "logo_icon.jpg", quality=95)
    for name in ("logo-removebg-preview.png", "logo_cropped-removebg-preview.png", "logo_transparent-removebg-preview.png"):
        mark.resize((512, 512), Image.Resampling.LANCZOS).save(IMG / name)

    icon.save(ROOT / "app.ico", format="ICO", sizes=ICO_SIZES)
    icon.save(IMG / "logo_icon.ico", format="ICO", sizes=ICO_SIZES)
    icon.save(IMG / "voiceflow.icns", format="ICNS")
    icon.save(DOCS / "favicon.ico", format="ICO", sizes=ICO_SIZES)
    for name in ("voiceflow-icon.svg", "voiceflow-mark.svg"):
        shutil.copy2(IMG / name, DOCS / name)
    square.save(DOCS / "voiceflow-icon.png")
    print("Updated app, website, Windows, Linux and macOS icon assets.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--render-svg", action="store_true")
    generate_icons(render=parser.parse_args().render_svg)
