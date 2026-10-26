"""Grid-based rendering primitives shared by procedural flowers."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Final

from PIL import Image, ImageDraw, ImageFont

CELL_WIDTH: Final = 10
CELL_HEIGHT: Final = 18
GRID_COLUMNS: Final = 140
CANVAS_WIDTH: Final = GRID_COLUMNS * CELL_WIDTH
CANVAS_HEIGHT: Final = 1400
GRID_ROWS: Final = math.ceil(CANVAS_HEIGHT / CELL_HEIGHT)

RGB = tuple[int, int, int]
Cell = tuple[float, str, RGB]

FONT_CANDIDATES: Final = (
    r"C:\Windows\Fonts\consola.ttf",
    r"C:\Windows\Fonts\cour.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
)


def load_grid_font() -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Load a monospaced font sized for the fixed 10x18 pixel cell."""
    for candidate in FONT_CANDIDATES:
        if Path(candidate).is_file():
            return ImageFont.truetype(candidate, CELL_HEIGHT)
    return ImageFont.load_default()


def make_grid() -> list[list[Cell | None]]:
    """Create an empty depth-buffered character grid."""
    return [[None for _ in range(GRID_COLUMNS)] for _ in range(GRID_ROWS)]


def put_cell(
    grid: list[list[Cell | None]],
    column: int,
    row: int,
    depth: float,
    character: str,
    color: RGB,
) -> None:
    """Write a cell only when it is closer than the currently visible surface."""
    if not (0 <= row < GRID_ROWS and 0 <= column < GRID_COLUMNS):
        return
    current = grid[row][column]
    if current is None or depth >= current[0]:
        grid[row][column] = (depth, character, color)


def clamp_channel(value: float) -> int:
    """Clamp a floating point color channel to RGB bounds."""
    return max(0, min(255, round(value)))


def shade_color(base: RGB, diffuse: float, specular: float = 0.0) -> RGB:
    """Apply diffuse and white specular lighting to a base material color."""
    diffuse = max(0.08, min(1.0, diffuse))
    return tuple(
        clamp_channel(channel * diffuse + 255.0 * specular)
        for channel in base
    )  # type: ignore[return-value]


def luminance(color: RGB) -> float:
    """Return perceptual luminance normalized to 0..1."""
    red, green, blue = color
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255.0


def light_character(luminosity: float) -> str:
    """Use dense glyphs in shadow and light glyphs on illuminated surfaces."""
    scale = "@#WM8%*+-. ,"
    index = round(max(0.0, min(1.0, luminosity)) * (len(scale) - 1))
    return scale[index]


def render_grid(grid: list[list[Cell | None]]) -> Image.Image:
    """Paint every occupied grid cell on a pure-black fixed-size canvas."""
    image = Image.new("RGB", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0))
    draw = ImageDraw.Draw(image)
    font = load_grid_font()
    for row, cells in enumerate(grid):
        for column, cell in enumerate(cells):
            if cell is None:
                continue
            _, character, color = cell
            draw.text(
                (column * CELL_WIDTH, row * CELL_HEIGHT),
                character,
                font=font,
                fill=color,
            )
    return image


def bezier_point(
    t: float,
    start: tuple[float, float],
    control_1: tuple[float, float],
    control_2: tuple[float, float],
    end: tuple[float, float],
) -> tuple[float, float]:
    """Calculate a point on a cubic Bezier curve."""
    inverse = 1.0 - t
    return (
        inverse**3 * start[0]
        + 3 * inverse**2 * t * control_1[0]
        + 3 * inverse * t**2 * control_2[0]
        + t**3 * end[0],
        inverse**3 * start[1]
        + 3 * inverse**2 * t * control_1[1]
        + 3 * inverse * t**2 * control_2[1]
        + t**3 * end[1],
    )
