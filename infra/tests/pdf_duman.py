"""İşçi imajı denemesi: biri yazılı, biri taranmış (yalnız resim) iki PDF Docling ile metne çevrilir."""

from io import BytesIO

from aegis_core.documents.docling_adapter import _convert_with_docling
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen.canvas import Canvas

NUMBER = "0000012788"

written = BytesIO()
canvas = Canvas(written)
canvas.drawString(72, 720, f"AEGIS deneme belgesi {NUMBER}")
canvas.save()

page = Image.new("RGB", (1240, 1754), "white")
font = ImageFont.load_default(size=48)
ImageDraw.Draw(page).text((120, 300), f"Vergi numarasi {NUMBER}", fill="black", font=font)
scanned = BytesIO()
page.save(scanned, "PDF", resolution=150)

for name, data in (("yazili", written), ("taranmis", scanned)):
    text = _convert_with_docling(data.getvalue(), f"{name}.pdf").text
    print(name, repr(text))
    assert NUMBER in text.replace(" ", ""), name
