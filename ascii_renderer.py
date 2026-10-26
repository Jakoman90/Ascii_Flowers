"""Phase 2: convert a rendered RGB pixel buffer to colored ASCII art."""

from __future__ import annotations

from pathlib import Path
from typing import Final

from PIL import Image, ImageDraw, ImageFont

CELL_WIDTH: Final = 10
CELL_HEIGHT: Final = 18
ASCII_COLUMNS: Final = 140
ASCII_ROWS: Final = 78
OUTPUT_WIDTH: Final = ASCII_COLUMNS * CELL_WIDTH
OUTPUT_HEIGHT: Final = ASCII_ROWS * CELL_HEIGHT
FONT_CANDIDATES: Final = (
    r"C:\Windows\Fonts\consola.ttf",
    r"C:\Windows\Fonts\cour.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
)


def load_grid_font() -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Load the monospaced font used by the final ASCII pass."""
    for candidate in FONT_CANDIDATES:
        if Path(candidate).is_file():
            return ImageFont.truetype(candidate, CELL_HEIGHT)
    return ImageFont.load_default()


def pixel_luminance(color: tuple[int, int, int]) -> float:
    """Return perceptual RGB luminance normalized to 0..1."""
    red, green, blue = color
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255.0


def brightness_character(luminance: float) -> str:
    """Map dark pixels to dense glyphs and bright pixels to light glyphs."""
    scale = "@#*+=-.,"
    normalized = max(0.0, min(1.0, luminance))
    index = round(normalized * (len(scale) - 1))
    return scale[index]


def pixel_buffer_to_ascii(pixel_buffer: Image.Image) -> Image.Image:
    """Convert the Phase 1 RGB image into a colored ASCII image."""
    source = pixel_buffer.convert("RGB").resize(
        (ASCII_COLUMNS, ASCII_ROWS), Image.Resampling.LANCZOS
    )
    output = Image.new("RGB", (OUTPUT_WIDTH, OUTPUT_HEIGHT), (0, 0, 0))
    draw = ImageDraw.Draw(output)
    font = load_grid_font()
    _, top, _, _ = font.getbbox("M")

    for row in range(ASCII_ROWS):
        for column in range(ASCII_COLUMNS):
            color = source.getpixel((column, row))
            character = (
                " "
                if color == (0, 0, 0)
                else brightness_character(pixel_luminance(color))
            )
            draw.text(
                (column * CELL_WIDTH, row * CELL_HEIGHT - top),
                character,
                font=font,
                fill=color,
            )
    return output
