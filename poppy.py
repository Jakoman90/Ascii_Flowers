"""Phase 1: direct neon poppy rendering with Pillow only."""

from __future__ import annotations

import colorsys
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

from ascii_renderer import pixel_buffer_to_ascii

RENDER_SIZE = 1000
OUTPUT_PATH = Path("fiore_3d_ascii.png")
PETAL_COUNT = 6
RGB = tuple[int, int, int]
Point = tuple[float, float]


def _rotate(point: Point, angle: float) -> Point:
    cosine, sine = math.cos(angle), math.sin(angle)
    return (
        point[0] * cosine - point[1] * sine,
        point[0] * sine + point[1] * cosine,
    )


def _single_petal_polygon(
    center: Point,
    angle: float,
    length: float,
    width: float,
    noise_offset: float,
    cup: float,
    curl: float,
) -> list[tuple[int, int]]:
    """Create one irregular, full petal outline from a polar curve."""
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
        local_y += (
            curl
            * width
            * math.sin(theta * 3.0 + noise_offset)
            * radial
            * 0.12
        )
        local_x += cup * length * (1.0 - radial) * 0.035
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
    depth: float,
    cup: float,
    curl: float,
) -> None:
    """Fill one petal with an inner crimson-to-outer-neon radial gradient."""
    mask = Image.new("L", canvas.size, 0)
    polygon = _single_petal_polygon(
        center,
        angle,
        length,
        width,
        noise_offset,
        cup,
        curl,
    )
    ImageDraw.Draw(mask).polygon(polygon, fill=255)
    shadow = Image.new("L", canvas.size, 0)
    shadow.paste(mask, (6, 10))
    shadow = shadow.filter(ImageFilter.GaussianBlur(5.0))
    shadow = shadow.point(lambda value: round(value * 0.34))
    canvas.paste((22, 2, 8), (0, 0), shadow)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    outline = ImageChops.subtract(
        mask.filter(ImageFilter.MaxFilter(9)),
        mask.filter(ImageFilter.MinFilter(9)),
    )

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
            local_x, local_y = _rotate(
                (x - center_x, y - center_y),
                -angle,
            )
            axial = max(0.0, min(1.0, local_x / max(length, 1.0)))
            across = max(0.0, min(1.0, 1.0 - abs(local_y) / max(width, 1.0)))
            cup_height = (
                cup
                * math.sin(axial * math.pi)
                * (0.55 + 0.45 * across)
            )
            fold = curl * (
                0.035 * math.sin(axial * math.tau * 3.0 + noise_offset)
                + 0.022 * math.sin(local_y / max(width, 1.0) * math.tau * 4.0)
            )
            surface_height = cup_height + fold
            slope_x = cup * math.pi * math.cos(axial * math.pi) / max(length, 1.0)
            slope_y = -cup * math.sin(axial * math.pi) * 0.45 / max(width, 1.0)
            surface_light = max(
                0.0,
                min(1.0, 0.5 + 0.9 * (0.55 - slope_x * 0.4 - slope_y * 0.3)),
            )
            fold_wave = (
                math.sin(axial * math.tau * 3.0 + noise_offset)
                + 0.55 * math.sin(local_y / max(width, 1.0) * math.tau * 2.5 - noise_offset)
            ) / 1.55
            longitudinal_light = 0.12 + 0.72 * axial + 0.12 * across
            light = max(
                0.0,
                min(1.0, longitudinal_light + 0.08 * fold_wave),
            )
            base_stain = math.exp(
                -((axial / 0.22) ** 2 + (local_y / max(width * 0.34, 1.0)) ** 2)
            )
            base_stain *= 0.82 + 0.18 * math.sin(noise_offset + local_y * 0.025)
            petal_light_direction = 0.5 + 0.5 * math.cos(angle - 0.7)
            body_hue = (
                hue
                + 0.018 * axial
                + 0.008 * fold_wave
                + 0.008 * petal_light_direction
            ) % 1.0
            value = (
                0.43
                + 0.25 * light
                + 0.12 * surface_light
                + 0.08 * surface_height
                + 0.06 * petal_light_direction
                - 0.22 * base_stain
            ) * depth
            saturation = min(
                1.0,
                0.98 - 0.14 * axial + 0.05 * base_stain,
            )
            rgb = colorsys.hsv_to_rgb(
                body_hue,
                saturation,
                max(0.22, min(1.0, value)),
            )
            # The final few pixels of the petal carry a hot neon edge.
            edge = max(
                0.0,
                min(1.0, (1.0 - across - 0.68) / 0.32),
            ) ** 0.7
            edge = max(edge, max(0.0, min(1.0, (axial - 0.86) / 0.14)))
            edge_rgb = colorsys.hsv_to_rgb(
                (hue + 0.025) % 1.0,
                0.72,
                min(1.0, depth + 0.18),
            )
            rgb = tuple(
                channel * (1.0 - edge) + edge_channel * edge
                for channel, edge_channel in zip(rgb, edge_rgb)
            )
            # A smooth curve carries saturated crimson into bright highlights.
            highlight = max(0.0, min(1.0, (light - 0.62) / 0.38)) ** 1.7
            highlight *= 0.35 + 0.65 * (1.0 - base_stain)
            pixels[x, y] = tuple(
                round(min(1.0, channel * (1.0 + 0.20 * highlight)) * 255)
                for channel in rgb
            )
    outline_color = colorsys.hsv_to_rgb(hue, 0.92, max(0.18, 0.34 * depth))
    gradient.paste(
        tuple(round(channel * 255) for channel in outline_color),
        (0, 0),
        outline,
    )
    canvas.paste(gradient, (0, 0), mask)
    crease = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    crease_draw = ImageDraw.Draw(crease)
    crease_color = (
        round(80 * depth),
        round(8 * depth),
        8,
        150,
    )
    base_half_width = width * 0.48
    crease_points = [
        _rotate((length * 0.08, -base_half_width), angle),
        _rotate((length * 0.08, base_half_width), angle),
    ]
    crease_draw.line(
        (
            center[0] + crease_points[0][0],
            center[1] + crease_points[0][1],
            center[0] + crease_points[1][0],
            center[1] + crease_points[1][1],
        ),
        fill=crease_color,
        width=5,
    )
    canvas.paste(crease, (0, 0), crease)


def _apply_view_transform(
    canvas: Image.Image,
    center: Point,
    rotation: float,
    y_scale: float,
) -> Image.Image:
    """Apply a subtle random tilt and vertical perspective to the whole flower."""
    cosine, sine = math.cos(rotation), math.sin(rotation)
    cx, cy = center
    return canvas.transform(
        canvas.size,
        Image.Transform.AFFINE,
        (
            cosine,
            sine / y_scale,
            cx - cosine * cx - sine * cy / y_scale,
            -sine,
            cosine / y_scale,
            cy + sine * cx - cosine * cy / y_scale,
        ),
        resample=Image.Resampling.BICUBIC,
        fillcolor=(0, 0, 0),
    )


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

    corolla_rotation = rng.uniform(-math.radians(4.0), math.radians(4.0))
    _draw_stem(canvas, center, rng)
    base_length = rng.uniform(220.0, 238.0)
    base_width = rng.uniform(150.0, 166.0)
    base_cup = rng.uniform(1.12, 1.34)
    base_curl = rng.uniform(1.02, 1.22)
    petals: list[tuple[Point, float, float, float, float, float, float, float]] = []
    for index in range(PETAL_COUNT):
        angle = (
            index * math.tau / PETAL_COUNT
            + corolla_rotation
            + rng.uniform(-math.radians(4.0), math.radians(4.0))
        )
        petal_center = (
            center[0] + math.cos(angle) * rng.uniform(38.0, 56.0)
            + rng.uniform(-6.0, 6.0),
            center[1] + math.sin(angle) * rng.uniform(28.0, 44.0)
            + rng.uniform(-5.0, 5.0),
        )
        petals.append(
            (
                petal_center,
                angle,
                base_length * rng.uniform(0.95, 1.05),
                base_width * rng.uniform(0.95, 1.05),
                rng.uniform(0.0, math.tau),
                0.82 + index * 0.06,
                base_cup * rng.uniform(0.95, 1.05),
                base_curl * rng.uniform(0.94, 1.06),
            )
        )

    rng.shuffle(petals)
    petals.sort(key=lambda petal: petal[0][1])
    for (
        petal_center,
        angle,
        length,
        width,
        noise_offset,
        depth,
        cup,
        curl,
    ) in petals:
        _petal_layer(
            canvas,
            petal_center,
            angle,
            length,
            width,
            hue,
            noise_offset,
            depth,
            cup,
            curl,
        )
    _draw_center(canvas, center, hue)
    return _apply_view_transform(
        canvas,
        center,
        rng.uniform(-math.radians(7.0), math.radians(7.0)),
        rng.uniform(0.94, 1.03),
    )


def render_poppy() -> Image.Image:
    """Run the Pillow pixel-buffer phase and then the ASCII post-processing phase."""
    return pixel_buffer_to_ascii(render_pixel_buffer())
