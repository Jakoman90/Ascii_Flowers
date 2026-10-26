"""Entry point for the procedural 3D-inspired ASCII flower renderer."""

from poppy import OUTPUT_PATH, render_poppy


def main() -> int:
    image = render_poppy()
    image.save(OUTPUT_PATH, format="PNG", optimize=True)
    print(f"Immagine salvata in: {OUTPUT_PATH.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
