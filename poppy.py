"""Procedural 3D-inspired ASCII poppy rendered on a rigid character grid."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image

from ascii_renderer import (
    CANVAS_HEIGHT,
    CANVAS_WIDTH,
    CELL_HEIGHT,
    CELL_WIDTH,
    GRID_COLUMNS,
    GRID_ROWS,
    RGB,
    bezier_point,
    light_character,
    luminance,
    make_grid,
    put_cell,
    render_grid,
    shade_color,
)

OUTPUT_PATH = Path("fiore_3d_ascii.png")


def _normalize(vector: tuple[float, float, float]) -> tuple[float, float, float]:
    length = math.sqrt(sum(component * component for component in vector))
    return tuple(component / length for component in vector)  # type: ignore[return-value]


def _dot(
    first: tuple[float, float, float],
    second: tuple[float, float, float],
) -> float:
    return sum(a * b for a, b in zip(first, second))


LIGHT = _normalize((-0.55, -0.75, 1.0))


def _petal_surface(
    grid: list[list[tuple[float, str, RGB] | None]],
    center_x: float,
    center_y: float,
    angle: float,
    z_base: float,
    petal_index: int,
) -> None:
    """Rasterize one tilted elliptical 3D petal into the depth buffer."""
    length = 900.0
    width = 560.0
    sin_angle, cos_angle = math.sin(angle), math.cos(angle)
    base_color: RGB = ((205, 18, 30), (235, 32, 45), (190, 12, 35))[petal_index % 3]
    for row in range(GRID_ROWS):
        screen_y = row * CELL_HEIGHT + CELL_HEIGHT / 2
        for column in range(GRID_COLUMNS):
            screen_x = column * CELL_WIDTH + CELL_WIDTH / 2
            dx, dy = screen_x - center_x, screen_y - center_y
            # Rotate into the petal's local coordinates.
            local_x = dx * cos_angle + dy * sin_angle
            local_y = -dx * sin_angle + dy * cos_angle
            u, v = local_x / length, local_y / width
            radius_squared = u * u + v * v
            if radius_squared > 1.0:
                continue

            dome = math.sqrt(1.0 - radius_squared)
            # The y projection is compressed: this is an oblique 3D view.
            z = z_base + 230.0 * dome
            normal = _normalize((-u * 0.75, -v * 0.55, 1.0))
            diffuse = max(0.0, _dot(normal, LIGHT))
            view = (0.0, 0.0, 1.0)
            reflection = _normalize(
                (
                    2.0 * diffuse * normal[0] - LIGHT[0],
                    2.0 * diffuse * normal[1] - LIGHT[1],
                    2.0 * diffuse * normal[2] - LIGHT[2],
                )
            )
            specular = max(0.0, _dot(reflection, view)) ** 22 * 0.5
            color = shade_color(base_color, 0.22 + 0.92 * diffuse, specular)
            character = light_character(luminance(color))
            put_cell(grid, column, row, z, character, color)


def _draw_stamens(
    grid: list[list[tuple[float, str, RGB] | None]],
    center_x: float,
    center_y: float,
) -> None:
    """Add bright 3D stamens projecting from the flower centre."""
    for index in range(72):
        angle = index * math.radians(137.5)
        radius = 90.0 + (index % 9) * 23.0
        x = center_x + math.cos(angle) * radius
        y = center_y + math.sin(angle) * radius * 0.56
        z = 900.0 + (index % 7) * 16.0
        color = ((255, 215, 55), (255, 145, 30), (255, 245, 180))[index % 3]
        column = round(x / CELL_WIDTH)
        row = round(y / CELL_HEIGHT)
        put_cell(grid, column, row, z, "@" if index % 2 else "*", color)


def _draw_stem(
    grid: list[list[tuple[float, str, RGB] | None]],
    center_x: float,
) -> None:
    """Draw a thick, shaded Bezier stem rather than a single line."""
    start = (center_x - 30.0, CANVAS_HEIGHT - 100.0)
    control_1 = (center_x - 80.0, CANVAS_HEIGHT * 0.72)
    control_2 = (center_x + 160.0, CANVAS_HEIGHT * 0.55)
    end = (center_x, CANVAS_HEIGHT * 0.34)
    for index in range(1800):
        t = index / 1799
        x, y = bezier_point(t, start, control_1, control_2, end)
        width = 42.0 + 18.0 * math.sin(t * math.pi)
        for offset in range(-round(width), round(width) + 1, CELL_WIDTH):
            column = round((x + offset) / CELL_WIDTH)
            row = round(y / CELL_HEIGHT)
            side_light = 0.75 + 0.25 * math.cos(offset / width * math.pi)
            color = shade_color((28, 145, 52), side_light)
            put_cell(grid, column, row, 80.0 + t * 80.0, "|", color)


def render_poppy() -> Image.Image:
    """Generate six overlapping lit petal surfaces on the character grid."""
    grid = make_grid()
    center_x, center_y = CANVAS_WIDTH * 0.50, CANVAS_HEIGHT * 0.29
    _draw_stem(grid, center_x)
    for index in range(6):
        angle = index * math.tau / 6.0 + math.radians(8.0)
        petal_x = center_x + math.cos(angle) * 300.0
        petal_y = center_y + math.sin(angle) * 210.0
        _petal_surface(grid, petal_x, petal_y, angle, 300.0 + index * 75.0, index)
    _draw_stamens(grid, center_x, center_y)
    return render_grid(grid)
