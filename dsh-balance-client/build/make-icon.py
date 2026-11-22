from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

OUT = Path(__file__).resolve().parent / "icon.ico"
SIZE = 1024
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

# Rounded square gradient: indigo -> violet -> coral, but distinct from MarkLens.
radius = 210
mask = Image.new("L", (SIZE, SIZE), 0)
mdraw = ImageDraw.Draw(mask)
mdraw.rounded_rectangle((38, 38, SIZE - 38, SIZE - 38), radius=radius, fill=255)
gradient = Image.new("RGB", (SIZE, SIZE))
gdraw = ImageDraw.Draw(gradient)
for y in range(SIZE):
    t = y / (SIZE - 1)
    if t < 0.55:
        u = t / 0.55
        color = (
            int(56 + (123 - 56) * u),
            int(92 + (77 - 92) * u),
            int(230 + (255 - 230) * u),
        )
    else:
        u = (t - 0.55) / 0.45
        color = (
            int(123 + (255 - 123) * u),
            int(77 + (90 - 77) * u),
            int(255 + (138 - 255) * u),
        )
    gdraw.line((0, y, SIZE, y), fill=color)
img.paste(gradient, (0, 0), mask)

# Inner highlight ring.
ring = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
rdraw = ImageDraw.Draw(ring)
rdraw.rounded_rectangle((72, 72, SIZE - 72, SIZE - 72), radius=radius - 34, outline=(255, 255, 255, 44), width=8)
img = Image.alpha_composite(img, ring)

draw = ImageDraw.Draw(img)
font_path = r"C:\Windows\Fonts\msyhbd.ttc"
font = ImageFont.truetype(font_path, 560)
text = "值"
box = draw.textbbox((0, 0), text, font=font)
tw, th = box[2] - box[0], box[3] - box[1]
x = (SIZE - tw) / 2 - box[0]
y = (SIZE - th) / 2 - box[1] - 18
# Soft shadow.
draw.text((x + 10, y + 14), text, font=font, fill=(20, 24, 60, 70))
draw.text((x, y), text, font=font, fill=(255, 255, 255, 245))

# Small brass dash under the glyph.
draw.rounded_rectangle((SIZE / 2 - 120, 760, SIZE / 2 + 120, 790), radius=15, fill=(255, 226, 166, 235))

img.save(OUT, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(OUT)
