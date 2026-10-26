"""Phase 1: direct neon poppy rendering with Pillow only."""

from __future__ import annotations

import colorsys
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from ascii_renderer import pixel_buffer_to_ascii

RENDER_SIZE = 800
OUTPUT_PATH = Path("fiore_3d_ascii.png")
PETAL_COUNT = 4
FLOWER_CENTER: Point = (400.0, 285.0)
STEM_BASE_Y = 438.0
RGB = tuple[int, int, int]
Point = tuple[float, float]


def _rotate(point: Point, angle: float) -> Point:
    cosine, sine = math.cos(angle), math.sin(angle)
    return (
        point[0] * cosine - point[1] * sine,
        point[0] * sine + point[1] * cosine,
    )


def _petal_polygon(
    center: Point,
    angle: float,
    length: float,
    width: float,
    noise_offset: float,
) -> list[tuple[int, int]]:
    """Create an irregular, full petal outline from a polar curve."""
    points: list[tuple[int, int]] = []
    for index in range(72):
        theta = math.tau * index / 72.0
        radial = 0.5 + 0.5 * math.cos(theta)
        edge_noise = (
            1.0
            + 0.075 * math.sin(theta * 7.0 + noise_offset)
            + 0.04 * math.sin(theta * 13.0 - noise_offset * 0.7)
        )
        local_x = length * radial * edge_noise
        local_y = width * math.sin(theta) * (0.72 + 0.12 * radial)
        rotated_x, rotated_y = _rotate((local_x, local_y), angle)
        points.append((round(center[0] + rotated_x), round(center[1] + rotated_y)))
    return points


def _petal_layer(
    canvas: Image.Image,
    center: Point,
    angle: float,
    length: float,
    width: float,
    hue: float,
    noise_offset: float,
) -> None:
    """Fill one petal with an inner crimson-to-outer-neon radial gradient."""
    mask = Image.new("L", canvas.size, 0)
    polygon = _petal_polygon(center, angle, length, width, noise_offset)
    ImageDraw.Draw(mask).polygon(polygon, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))

    gradient = Image.new("RGB", canvas.size, (0, 0, 0))
    pixels = gradient.load()
    center_x, center_y = center
    for y in range(max(0, round(center_y - width)), min(RENDER_SIZE, round(center_y + width))):
        for x in range(max(0, round(center_x - length)), min(RENDER_SIZE, round(center_x + length))):
            distance = math.sqrt(
                ((x - center_x) / max(length, 1.0)) ** 2
                + ((y - center_y) / max(width, 1.0)) ** 2
            )
            light = max(0.0, min(1.0, 1.0 - distance))
            value = 0.48 + 0.52 * light
            if distance < 0.24:
                value *= 0.84
            pixels[x, y] = tuple(
                round(channel * 255)
                for channel in colorsys.hsv_to_rgb(hue, 1.0, value)
            )
    canvas.paste(gradient, (0, 0), mask)


def _draw_stem(canvas: Image.Image) -> None:
    """Draw a curved, thick stem with a bright green side highlight."""
    draw = ImageDraw.Draw(canvas)
    points: list[Point] = []
    for index in range(31):
        t = index / 30.0
        x = 400.0 + 14.0 * math.sin(t * math.pi * 0.85)
        y = 770.0 - (770.0 - STEM_BASE_Y) * t
        points.append((x, y))
    for index in range(len(points) - 1):
        width = round(34.0 - 8.0 * index / len(points))
        draw.line((*points[index], *points[index + 1]), fill=(20, 165, 48), width=width)
        highlight = max(2, width // 5)
        draw.line(
            (points[index][0] - width // 4, points[index][1],
             points[index + 1][0] - width // 4, points[index + 1][1]),
            fill=(75, 245, 82),
            width=highlight,
        )


def _draw_center(canvas: Image.Image, center: Point, hue: float) -> None:
    """Draw the raised button and luminous yellow-orange stamens."""
    draw = ImageDraw.Draw(canvas)
    cx, cy = center
    for radius in range(105, 18, -3):
        amount = 1.0 - radius / 105.0
        color = (
            round(80 + 150 * amount),
            round(18 + 85 * amount),
            round(8 + 12 * amount),
        )
        draw.ellipse((cx - radius, cy - radius * 0.62, cx + radius, cy + radius * 0.62), fill=color)
    for index in range(48):
        angle = index * math.radians(137.5)
        radius = 24.0 + (index % 8) * 8.5
        x = cx + math.cos(angle) * radius
        y = cy + math.sin(angle) * radius * 0.62
        size = 5 if index % 3 else 7
        color: RGB = ((255, 242, 45), (255, 150, 25), (255, 255, 180))[index % 3]
        draw.ellipse((x - size, y - size, x + size, y + size), fill=color)


def render_pixel_buffer(rng: random.Random | None = None) -> Image.Image:
    """Generate the clean neon RGB pixel buffer for Phase 2."""
    rng = rng or random.Random()
    canvas = Image.new("RGB", (RENDER_SIZE, RENDER_SIZE), (0, 0, 0))
    center = FLOWER_CENTER
    hue = rng.uniform(0.0, 0.16)

    for index in range(PETAL_COUNT):
        angle = index * math.tau / PETAL_COUNT + rng.uniform(-0.18, 0.18)
        petal_center = (
            center[0] + math.cos(angle) * 58.0,
            center[1] + math.sin(angle) * 38.0,
        )
        _petal_layer(
            canvas,
            petal_center,
            angle,
            rng.uniform(215.0, 245.0),
            rng.uniform(145.0, 170.0),
            hue,
            rng.uniform(0.0, math.tau),
        )
    _draw_stem(canvas)
    _draw_center(canvas, center, hue)
    return canvas


def render_poppy() -> Image.Image:
    """Run the Pillow pixel-buffer phase and then the ASCII post-processing phase."""
    return pixel_buffer_to_ascii(render_pixel_buffer())
