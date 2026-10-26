"""Phase 2: convert a rendered RGB pixel buffer to colored ASCII art."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Final

from PIL import Image, ImageDraw, ImageFont

CELL_WIDTH: Final = 9
CELL_HEIGHT: Final = 13
ROW_ADVANCE: Final = round(CELL_HEIGHT * 0.85)
ASCII_COLUMNS: Final = 170
ASCII_ROWS: Final = 125
OUTPUT_WIDTH: Final = ASCII_COLUMNS * CELL_WIDTH
OUTPUT_HEIGHT: Final = (ASCII_ROWS - 1) * ROW_ADVANCE + CELL_HEIGHT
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
    """Map luminance continuously onto the ASCII density scale."""
    scale = "@#%&8*+="
    normalized = max(0.0, min(1.0, luminance))
    # Compress midtones toward denser glyphs; only the brightest edge cells
    # reach the lightweight punctuation at the end of the scale.
    adjusted = normalized**1.35
    index = min(len(scale) - 1, int(adjusted * len(scale)))
    return scale[index]


def pixel_buffer_to_ascii(pixel_buffer: Image.Image) -> Image.Image:
    """Convert the Phase 1 RGB image into a colored ASCII image."""
    source = pixel_buffer.convert("RGB").resize(
        (ASCII_COLUMNS, ASCII_ROWS), Image.Resampling.BOX
    )
    output = Image.new("RGB", (OUTPUT_WIDTH, OUTPUT_HEIGHT), (0, 0, 0))
    draw = ImageDraw.Draw(output)
    font = load_grid_font()
    _, top, _, _ = font.getbbox("M")

    for row in range(ASCII_ROWS):
        for column in range(ASCII_COLUMNS):
            color = source.getpixel((column, row))
            if color == (0, 0, 0):
                character = " "
            else:
                noise = 0.035 * (
                    math.sin(column * 2.399 + row * 0.731)
                    + 0.5 * math.sin(column * 0.917 - row * 1.673)
                )
                noisy_luminance = max(
                    0.0, min(1.0, pixel_luminance(color) + noise)
                )
                character = brightness_character(noisy_luminance)
                neighbors = (
                    (column - 1, row),
                    (column + 1, row),
                    (column, row - 1),
                    (column, row + 1),
                )
                is_outer_edge = any(
                    0 <= neighbor_column < ASCII_COLUMNS
                    and 0 <= neighbor_row < ASCII_ROWS
                    and source.getpixel((neighbor_column, neighbor_row)) == (0, 0, 0)
                    for neighbor_column, neighbor_row in neighbors
                )
                if is_outer_edge:
                    character = "," if noisy_luminance > 0.82 else "."
            draw.text(
                (column * CELL_WIDTH, row * ROW_ADVANCE - top),
                character,
                font=font,
                fill=color,
            )
    return output
