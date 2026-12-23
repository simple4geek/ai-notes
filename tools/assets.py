# Regenerates brand/public from brand/source.png: uv run --with pillow --with scipy tools/assets.py
from pathlib import Path
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
out = root / "brand/public"
(out / "icons").mkdir(parents=True, exist_ok=True)

src = Image.open(root / "brand/source.png").convert("RGBA")
# Treat a white background as transparent.
if src.getpixel((0, 0))[3] == 255:
    src.putdata([(r, g, b, max(0, min(255, (255 - min(r, g, b)) * 3))) for r, g, b, _ in src.getdata()])
alpha = src.getchannel("A").point(lambda a: 255 if a > 40 else 0)
# The heart mark and the email line touch no common pixels: keep the shapes that start in the upper half.
box = alpha.getbbox()
labels, _ = ndimage.label(np.array(alpha) > 0, structure=np.ones((3, 3)))
middle = box[1] + (box[3] - box[1]) * 0.5
keep = [i + 1 for i, (ys, _x) in enumerate(ndimage.find_objects(labels)) if ys.start < middle]
mark = src.copy()
mark.putalpha(Image.fromarray(np.where(np.isin(labels, keep), np.array(src.getchannel("A")), 0).astype("uint8")))
mark = mark.crop(mark.getchannel("A").getbbox())

def square(size, pad=0.1, bg=(255, 255, 255, 255), radius=0.22):
    s = 1024
    tile = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(tile).rounded_rectangle((0, 0, s - 1, s - 1), int(s * radius), fill=bg)
    inner = int(s * (1 - 2 * pad))
    k = min(inner / mark.width, inner / mark.height)
    m = mark.resize((round(mark.width * k), round(mark.height * k)), Image.LANCZOS)
    tile.alpha_composite(m, ((s - m.width) // 2, (s - m.height) // 2))
    return tile.resize((size, size), Image.LANCZOS)

square(520).save(out / "logo.png")
square(520).save(out / "fallback.png")
for n in (30, 44, 71, 89, 107, 142, 150, 284, 310):
    square(n).save(out / f"icons/Square{n}x{n}Logo.png")
square(256, pad=0.06).save(out / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

font = ImageFont.truetype(str(root / "tools/Fredoka.ttf"), 440)
font.set_variation_by_name("Bold")
for name, colour in (("logo-light-title.png", (49, 46, 129, 255)), ("logo-dark-title.png", (255, 255, 255, 255))):
    im = Image.new("RGBA", (1800, 750), (0, 0, 0, 0))
    k = 520 / mark.width
    m = mark.resize((520, round(mark.height * k)), Image.LANCZOS)
    if "dark" in name:  # the navy end of the mark disappears on a dark background
        ImageDraw.Draw(im).rounded_rectangle((60, 75, 620, 675), 120, fill=(255, 255, 255, 255))
    im.alpha_composite(m, (80, (750 - m.height) // 2))
    ImageDraw.Draw(im).text((680, 375), "Pidz", font=font, fill=colour, anchor="lm")
    im.crop(im.getbbox()).save(out / name)

# Loading animation: the mark gently pulsing.
frames = []
for i in range(20):
    k = 0.82 + 0.18 * (1 - abs(i - 10) / 10)
    frame = Image.new("RGBA", (200, 200), (255, 255, 255, 255))
    w = round(170 * k)
    m = mark.resize((w, round(mark.height * w / mark.width)), Image.LANCZOS)
    frame.alpha_composite(m, ((200 - m.width) // 2, (200 - m.height) // 2))
    frames.append(frame.convert("RGB"))
frames[0].save(out / "loading.gif", save_all=True, append_images=frames[1:], duration=60, loop=0)
