# make-icons: turns store/icon-source.png (from tools/make-store-art.js) into the app's icons and the Play icon,
# and store/feature-source.png into the 1024 x 500 feature graphic with the store name across it.
#   python tools/make-icons.py
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
STORE = ROOT / "store"
RESOURCES = ROOT / "android" / "Resources"

# Each Android screen density's folder and its icon size in pixels
DENSITIES = {
    "drawable": 192,
    "drawable-mdpi": 48,
    "drawable-hdpi": 72,
    "drawable-xhdpi": 96,
    "drawable-xxhdpi": 144,
    "drawable-xxxhdpi": 192,
}

# The game's yellow and dark blue, as on its start card
YELLOW = (226, 214, 92)
DARK = (20, 20, 40)


def middle_square(picture):
    """The largest square from the middle of a picture."""
    width, height = picture.size
    side = min(width, height)
    left = (width - side) // 2
    top = (height - side) // 2
    return picture.crop((left, top, left + side, top + side))


def make_icons():
    """The Play icon (512) and one icon for each screen density."""
    square = middle_square(Image.open(STORE / "icon-source.png").convert("RGB"))

    # Google Play's icon
    square.resize((512, 512), Image.LANCZOS).save(STORE / "icon-512.png")

    # For each density: its own folder and size
    for folder, size in DENSITIES.items():
        target = RESOURCES / folder
        target.mkdir(parents=True, exist_ok=True)
        square.resize((size, size), Image.LANCZOS).save(target / "icon.png")


def bold_font(size):
    """A heavy font from Windows, or Pillow's own if it's missing."""
    for name in ("seguibl.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def make_feature_graphic():
    """The 1024 x 500 banner: a level from above with the store name, CLIMB UNSEEN, across the top."""
    picture = Image.open(STORE / "feature-source.png").convert("RGB").resize((1024, 500), Image.LANCZOS)
    draw = ImageDraw.Draw(picture)
    font = bold_font(104)
    words = "CLIMB UNSEEN"

    # Centred near the top, yellow with a dark outline and a blue drop shadow like the start card
    box = draw.textbbox((0, 0), words, font=font)
    left = (1024 - (box[2] - box[0])) // 2
    draw.text((left + 5, 13), words, font=font, fill=(58, 74, 168))
    draw.text((left, 8), words, font=font, fill=YELLOW, stroke_width=4, stroke_fill=DARK)
    picture.save(STORE / "feature-graphic.png")


if __name__ == "__main__":
    make_icons()
    make_feature_graphic()
    print("Icons and feature graphic saved")
