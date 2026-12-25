"""Small, consistent line icons shared by the Tk and Cocoa recording indicators.

The icons are drawn at three times their display size and cached. They do not
depend on emoji fonts or a GIF decoder, so every desktop uses the same artwork.
"""

from functools import lru_cache
from io import BytesIO
import math
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

BACKGROUND = "#101c20"
BORDER = "#30484a"
FOREGROUND = "#edf9f6"
MUTED = "#a5bdb7"
ACCENT = "#66e8c1"
ICON_SIZE = 32
ANIMATION_FRAMES = 12


def notification_icon(message: str) -> str:
    """Only actual completed actions get a success checkmark."""
    text = message.casefold()
    if "password" in text:
        return "shield"
    if "select text" in text or "no ai edit" in text:
        return "selection"
    if "loading" in text:
        return "processing"
    if "paused" in text:
        return "pause"
    if text in {"saved", "last ai edit undone", "dictation resumed"}:
        return "check"
    return "info"


def icon_for_state(state: str, message: str = "") -> str:
    return notification_icon(message) if state == "notification" else {
        "listening": "microphone", "processing": "processing", "ai_edit": "edit",
    }.get(state, "info")


@lru_cache(maxsize=48)
def render_icon(kind: str, phase: int = 0) -> Image.Image:
    """Return a 32 px RGBA line icon; callers must not mutate cached images."""
    scale = 3
    image = Image.new("RGBA", (ICON_SIZE * scale, ICON_SIZE * scale))
    draw = ImageDraw.Draw(image)
    color = ACCENT

    def coords(values):
        return tuple(round(value * scale) for value in values)

    def line(points, fill=color, width=1.8):
        pixels = [coords(point) for point in points]
        draw.line(pixels, fill=fill, width=round(width * scale), joint="curve")
        radius = width * scale / 2
        for x, y in (pixels[0], pixels[-1]):
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=fill)

    if kind == "microphone":
        draw.rounded_rectangle(coords((12, 5, 20, 20)), radius=4 * scale,
                               outline=color, width=2 * scale)
        draw.arc(coords((8, 10, 24, 25)), 0, 180, fill=color, width=2 * scale)
        line([(8, 16), (8, 18)])
        line([(24, 16), (24, 18)])
        line([(16, 25), (16, 29)])
        line([(12, 29), (20, 29)])
    elif kind == "processing":
        draw.ellipse(coords((6, 6, 26, 26)), outline=BORDER, width=2 * scale)
        start = (phase % ANIMATION_FRAMES) * 360 / ANIMATION_FRAMES - 90
        draw.arc(coords((6, 6, 26, 26)), start, start + 110,
                 fill=color, width=2 * scale)
    elif kind == "edit":
        line([(8, 21), (20, 9), (24, 13), (12, 25), (6, 27), (8, 21)])
        line([(18, 11), (22, 15)])
        line([(25, 3), (25, 7)])
        line([(23, 5), (27, 5)])
    elif kind == "check":
        line([(7, 17), (13, 23), (25, 10)], width=2.2)
    elif kind == "pause":
        line([(11, 8), (11, 25)], width=2.5)
        line([(21, 8), (21, 25)], width=2.5)
    elif kind == "shield":
        line([(16, 4), (26, 8), (25, 19), (22, 24), (16, 28),
              (10, 24), (7, 19), (6, 8), (16, 4)])
        line([(12, 16), (15, 19), (21, 12)])
    elif kind == "selection":
        for corner in (((10, 5), (5, 5), (5, 10)), ((22, 5), (27, 5), (27, 10)),
                       ((5, 22), (5, 27), (10, 27)), ((27, 22), (27, 27), (22, 27))):
            line(corner)
        line([(11, 12), (21, 12)])
        line([(16, 12), (16, 21)])
        line([(13, 21), (19, 21)])
    else:
        draw.ellipse(coords((5, 5, 27, 27)), outline=color, width=2 * scale)
        line([(16, 14), (16, 22)])
        draw.ellipse(coords((15, 9, 17, 11)), fill=color)
    return image.resize((ICON_SIZE, ICON_SIZE), Image.Resampling.LANCZOS)


@lru_cache(maxsize=48)
def icon_png(kind: str, phase: int = 0) -> bytes:
    """Cocoa consumes the exact same artwork as Tk, encoded in memory."""
    buffer = BytesIO()
    render_icon(kind, phase).save(buffer, format="PNG")
    return buffer.getvalue()


@lru_cache(maxsize=1)
def _hud_font():
    base = Path(sys._MEIPASS) if getattr(sys, 'frozen', False) else Path(__file__).resolve().parents[1]
    return ImageFont.truetype(str(base / 'static/fonts/NotoSans-Regular.ttf'), 42)


def render_content(kind: str, text: str, phase: int = 0) -> Image.Image:
    """Antialiased label even when a Linux Tk build lacks scalable X fonts."""
    scale = 3
    font = _hud_font()
    text = text[:160]
    lines = []
    line = ''
    for word in text.split():
        candidate = f'{line} {word}'.strip()
        if line and font.getlength(candidate) > 300 * scale:
            lines.append(line)
            line = word
        else:
            line = candidate
    lines.append(line)
    width = min(300, math.ceil(max(font.getlength(line) for line in lines) / scale))
    height = max(32, len(lines) * 22)
    image = Image.new('RGBA', ((44 + width) * scale, height * scale))
    draw = ImageDraw.Draw(image)
    for index, line in enumerate(lines):
        draw.text((44 * scale, (height / 2 + (index - (len(lines) - 1) / 2) * 22) * scale),
                  line, font=font, fill=FOREGROUND, anchor='lm')
    image = image.resize((44 + width, height), Image.Resampling.LANCZOS)
    image.alpha_composite(render_icon(kind, phase), (0, (height - 32) // 2))
    return image


def pulse_color(phase: int) -> str:
    """A quiet breathing dot; this is a recording indicator, not an audio meter."""
    strength = (math.sin(phase * math.tau / ANIMATION_FRAMES) + 1) / 2
    low, high = (54, 120, 105), (102, 232, 193)
    rgb = [round(a + strength * (b - a)) for a, b in zip(low, high)]
    return "#" + "".join(f"{channel:02x}" for channel in rgb)
