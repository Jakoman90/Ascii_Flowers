"""Procedural 3D-inspired ASCII poppy rendered on a rigid character grid."""

from __future__ import annotations

import math
import colorsys
import random
from dataclasses import dataclass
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
PETAL_COUNT = 6


@dataclass(frozen=True)
class PoppyParameters:
    """Randomized parameters describing one generated poppy."""

    noise_offset: float
    global_rotation: float
    petal_radius: float
    petal_variations: tuple[float, ...]
    stem_control_1: tuple[float, float]
    stem_control_2: tuple[float, float]
    stem_start_y: float
    stem_width: float
    green_jitter: int
    petal_hue: float


def random_parameters(rng: random.Random) -> PoppyParameters:
    """Create a fresh random shape, noise field and palette for this run."""
    return PoppyParameters(
        noise_offset=rng.uniform(0.0, math.tau * 100.0),
        global_rotation=math.radians(rng.uniform(-20.0, 20.0)),
        petal_radius=380.0 * rng.uniform(0.85, 1.15),
        petal_variations=tuple(rng.uniform(0.90, 1.10) for _ in range(PETAL_COUNT)),
        stem_control_1=(
            rng.uniform(-0.10, 0.10),
            rng.uniform(0.76, 0.84),
        ),
        stem_control_2=(
            rng.uniform(-0.16, 0.16),
            rng.uniform(0.54, 0.64),
        ),
        stem_start_y=rng.uniform(0.94, 0.98),
        stem_width=rng.uniform(17.0, 29.0),
        green_jitter=rng.randint(-25, 25),
        petal_hue=rng.uniform(0.0, 0.16),
    )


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
    params: PoppyParameters,
) -> None:
    """Rasterize an irregular, neon petal into the depth buffer."""
    length = params.petal_radius * params.petal_variations[petal_index]
    width = 235.0 * (0.94 + 0.10 * math.cos(petal_index * 1.7))
    sin_angle, cos_angle = math.sin(angle), math.cos(angle)
    saturation = 0.98
    for row in range(GRID_ROWS):
        screen_y = row * CELL_HEIGHT + CELL_HEIGHT / 2
        for column in range(GRID_COLUMNS):
            screen_x = column * CELL_WIDTH + CELL_WIDTH / 2
            dx, dy = screen_x - center_x, screen_y - center_y
            # Rotate into the petal's local coordinates.
            local_x = dx * cos_angle + dy * sin_angle
            local_y = -dx * sin_angle + dy * cos_angle
            u, v = local_x / length, local_y / width
            radius = math.sqrt(u * u + v * v)
            theta = math.atan2(v, u)
            # Several frequencies make the rim look torn and crumpled.
            edge_noise = (
                0.075
                * math.sin(theta * 9.0 + petal_index * 1.3 + params.noise_offset)
                + 0.045
                * math.sin(theta * 17.0 - petal_index * 0.8 + params.noise_offset * 0.7)
                + 0.025
                * math.cos(theta * 31.0 + radius * 9.0 + params.noise_offset * 1.3)
            )
            petal_limit = (
                0.82
                + 0.10 * math.cos(4.0 * theta + petal_index * 0.35)
                + edge_noise
            )
            if radius > petal_limit:
                continue

            dome = max(0.0, math.sqrt(1.0 - min(1.0, radius / petal_limit)))
            # The y projection is compressed: this is an oblique 3D view.
            z = z_base + 130.0 * dome
            normal = _normalize(
                (-u * 0.62, -v * 0.48, 1.0)
            )
            diffuse = max(0.0, _dot(normal, LIGHT))
            view = (0.0, 0.0, 1.0)
            reflection = _normalize(
                (
                    2.0 * diffuse * normal[0] - LIGHT[0],
                    2.0 * diffuse * normal[1] - LIGHT[1],
                    2.0 * diffuse * normal[2] - LIGHT[2],
                )
            )
            specular = max(0.0, _dot(reflection, view)) ** 18 * 0.95
            value = max(0.24, min(1.0, 0.30 + 0.68 * diffuse + specular))
            red, green, blue = colorsys.hsv_to_rgb(
                params.petal_hue,
                saturation,
                value,
            )
            color: RGB = (round(red * 255), round(green * 255), round(blue * 255))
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
        color = ((255, 240, 40), (255, 150, 25), (255, 255, 210))[index % 3]
        column = round(x / CELL_WIDTH)
        row = round(y / CELL_HEIGHT)
        put_cell(grid, column, row, z, "@" if index % 2 else "*", color)


def _draw_stem(
    grid: list[list[tuple[float, str, RGB] | None]],
    center_x: float,
    params: PoppyParameters,
) -> None:
    """Draw a thick, shaded Bezier stem rather than a single line."""
    start = (center_x - 15.0, CANVAS_HEIGHT * params.stem_start_y)
    control_1 = (
        center_x + CANVAS_WIDTH * params.stem_control_1[0],
        CANVAS_HEIGHT * params.stem_control_1[1],
    )
    control_2 = (
        center_x + CANVAS_WIDTH * params.stem_control_2[0],
        CANVAS_HEIGHT * params.stem_control_2[1],
    )
    end = (center_x, CANVAS_HEIGHT * 0.34)
    for index in range(1800):
        t = index / 1799
        x, y = bezier_point(t, start, control_1, control_2, end)
        width = params.stem_width + 9.0 * math.sin(t * math.pi)
        for offset in range(-round(width), round(width) + 1, CELL_WIDTH):
            column = round((x + offset) / CELL_WIDTH)
            row = round(y / CELL_HEIGHT)
            side_light = 0.75 + 0.25 * math.cos(offset / width * math.pi)
            green = max(80, min(255, 205 + params.green_jitter))
            color = shade_color((35, green, 70), side_light)
            put_cell(grid, column, row, 80.0 + t * 80.0, "|", color)


def render_poppy() -> Image.Image:
    """Generate six overlapping lit petal surfaces on the character grid."""
    rng = random.Random()
    params = random_parameters(rng)
    grid = make_grid()
    center_x, center_y = CANVAS_WIDTH * 0.50, CANVAS_HEIGHT * 0.29
    _draw_stem(grid, center_x, params)
    for index in range(PETAL_COUNT):
        angle = (
            index * math.tau / PETAL_COUNT
            + math.radians(8.0)
            + params.global_rotation
        )
        petal_x = center_x + math.cos(angle) * 150.0
        petal_y = center_y + math.sin(angle) * 105.0
        _petal_surface(
            grid,
            petal_x,
            petal_y,
            angle,
            150.0 + index * 38.0,
            index,
            params,
        )
    _draw_stamens(grid, center_x, center_y)
    return render_grid(grid)
