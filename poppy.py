"""Phase 1: direct neon poppy rendering with Pillow only."""

from __future__ import annotations

import colorsys
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from ascii_renderer import pixel_buffer_to_ascii

RENDER_SIZE = 1000
OUTPUT_PATH = Path("fiore_3d_ascii.png")
PETAL_COUNT = 4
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

    dark_rgb = tuple(
        round(channel * 255)
        for channel in colorsys.hsv_to_rgb(hue, 0.88, 0.72)
    )
    gradient = Image.new("RGB", canvas.size, dark_rgb)
    pixels = gradient.load()
    center_x, center_y = center
    extent = math.ceil(math.hypot(length, width))
    for y in range(max(0, round(center_y - extent)), min(RENDER_SIZE, round(center_y + extent + 1))):
        for x in range(max(0, round(center_x - extent)), min(RENDER_SIZE, round(center_x + extent + 1))):
            distance = math.sqrt(
                ((x - center_x) / max(length, 1.0)) ** 2
                + ((y - center_y) / max(width, 1.0)) ** 2
            )
            light = max(0.0, min(1.0, 1.0 - distance))
            # Keep shadows saturated while transitioning smoothly to warm highlights.
            value = 0.62 + 0.28 * light
            saturation = max(0.22, 0.94 - light * 0.68)
            rgb = colorsys.hsv_to_rgb(hue, saturation, min(1.0, value))
            # The final few pixels of the petal carry a hot neon edge.
            edge = max(0.0, min(1.0, (distance - 0.82) / 0.18)) ** 0.7
            edge_rgb = colorsys.hsv_to_rgb((hue + 0.025) % 1.0, 0.72, 1.0)
            rgb = tuple(
                channel * (1.0 - edge) + edge_channel * edge
                for channel, edge_channel in zip(rgb, edge_rgb)
            )
            # A smooth curve carries saturated crimson into bright highlights.
            highlight = max(0.0, min(1.0, (light - 0.48) / 0.52)) ** 1.5
            pixels[x, y] = tuple(
                round((channel * (1.0 - highlight) + highlight) * 255)
                for channel in rgb
            )
    canvas.paste(gradient, (0, 0), mask)


def _bezier_point(
    t: float,
    start: Point,
    control_1: Point,
    control_2: Point,
    end: Point,
) -> Point:
    """Return one point on a cubic Bezier curve."""
    inverse = 1.0 - t
    return (
        inverse**3 * start[0]
        + 3.0 * inverse**2 * t * control_1[0]
        + 3.0 * inverse * t**2 * control_2[0]
        + t**3 * end[0],
        inverse**3 * start[1]
        + 3.0 * inverse**2 * t * control_1[1]
        + 3.0 * inverse * t**2 * control_2[1]
        + t**3 * end[1],
    )


def _draw_stem(
    canvas: Image.Image,
    corolla_center: Point,
    rng: random.Random,
) -> None:
    """Draw a stochastic Bezier stem connected to the lower corolla."""
    draw = ImageDraw.Draw(canvas)
    center_x, center_y = corolla_center
    stem_base_y = rng.uniform(900.0, 960.0)
    start = (center_x, center_y + 105.0)
    end = (rng.uniform(330.0, 470.0), stem_base_y)
    control_1 = (
        center_x + rng.uniform(-115.0, 115.0),
        center_y + rng.uniform(145.0, 235.0),
    )
    control_2 = (
        end[0] + rng.uniform(-125.0, 125.0),
        stem_base_y - rng.uniform(160.0, 280.0),
    )
    base_green = rng.choice(
        ((38, 190, 62), (72, 165, 48), (48, 220, 82), (105, 185, 55))
    )
    points: list[Point] = []
    for index in range(49):
        t = index / 48.0
        point = _bezier_point(t, start, control_1, control_2, end)
        points.append((max(24.0, min(776.0, point[0])), point[1]))
    for index in range(len(points) - 1):
        width = round(34.0 - 10.0 * index / len(points))
        draw.line(
            (*points[index], *points[index + 1]),
            fill=base_green,
            width=width,
        )
        highlight = max(2, width // 5)
        dx = points[index + 1][0] - points[index][0]
        dy = points[index + 1][1] - points[index][1]
        segment_length = math.hypot(dx, dy) or 1.0
        normal_x, normal_y = -dy / segment_length, dx / segment_length
        offset = width * 0.22
        draw.line(
            (
                points[index][0] + normal_x * offset,
                points[index][1] + normal_y * offset,
                points[index + 1][0] + normal_x * offset,
                points[index + 1][1] + normal_y * offset,
            ),
            fill=tuple(min(255, channel + 55) for channel in base_green),
            width=highlight,
        )


def _draw_center(canvas: Image.Image, center: Point, hue: float) -> None:
    """Draw the raised button and luminous yellow-orange stamens."""
    draw = ImageDraw.Draw(canvas)
    cx, cy = center
    for radius in range(105, 18, -3):
        amount = 1.0 - radius / 105.0
        color = (
            round(115 + 125 * amount),
            round(28 + 105 * amount),
            round(12 + 30 * amount),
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
    """Generate the clean neon RGB pixel buffer for Phase 1."""
    rng = rng or random.Random()
    canvas = Image.new("RGB", (RENDER_SIZE, RENDER_SIZE), (0, 0, 0))
    center = (rng.uniform(480.0, 520.0), rng.uniform(400.0, 450.0))
    # Red, orange, gold, plus occasional magenta variations.
    hue_ranges = ((0.0, 0.07), (0.97, 1.0))
    hue_min, hue_max = hue_ranges[rng.randrange(len(hue_ranges))]
    hue = rng.uniform(hue_min, hue_max)

    corolla_rotation = rng.uniform(-math.radians(22.0), math.radians(22.0))
    _draw_stem(canvas, center, rng)
    for index in range(PETAL_COUNT):
        angle = index * math.tau / PETAL_COUNT + corolla_rotation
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
    _draw_center(canvas, center, hue)
    return canvas


def render_poppy() -> Image.Image:
    """Run the Pillow pixel-buffer phase and then the ASCII post-processing phase."""
    return pixel_buffer_to_ascii(render_pixel_buffer())
