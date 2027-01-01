"""İşçi imajı denemesi: konteynerin içinde bir PDF üretir ve Docling ile metne çevirir."""

from io import BytesIO

from reportlab.pdfgen.canvas import Canvas

from aegis_core.documents.docling_adapter import _convert_with_docling

buffer = BytesIO()
canvas = Canvas(buffer)
canvas.drawString(72, 720, "AEGIS deneme belgesi 0000012788")
canvas.save()
text = _convert_with_docling(buffer.getvalue(), "deneme.pdf").text
assert "0000012788" in text, text
print("tamam")
