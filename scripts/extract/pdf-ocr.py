"""OCR de PDFs con texto en imagen, usando el motor de Windows (mismo enfoque que ShareX).

Requisitos: pip install --user pymupdf winsdk  (Windows 10/11 con paquete de idioma).

Uso:
  python scripts/extract/pdf-ocr.py archivo.pdf [--out salida.md] [--dpi 200]
  python scripts/extract/pdf-ocr.py --check
"""

import argparse
import asyncio
import sys

import pymupdf as fitz  # PyMuPDF

from winsdk.windows.globalization import Language
from winsdk.windows.graphics.imaging import BitmapDecoder
from winsdk.windows.media.ocr import OcrEngine
from winsdk.windows.storage.streams import DataWriter, InMemoryRandomAccessStream


async def ocr_png(png_bytes: bytes, lang: str) -> str:
    stream = InMemoryRandomAccessStream()
    writer = DataWriter(stream)
    writer.write_bytes(png_bytes)
    await writer.store_async()
    stream.seek(0)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_language(Language(lang))
    if engine is None:
        raise RuntimeError(f"Windows OCR no disponible para {lang}")
    result = await engine.recognize_async(bitmap)
    return result.text


async def main_async(args):
    langs = [l.language_tag for l in OcrEngine.available_recognizer_languages]
    if args.check:
        print("Windows OCR:", ", ".join(langs) or "sin idiomas")
        print("PyMuPDF:", fitz.VersionBind)
        return
    lang = args.lang
    if lang not in langs:
        print(f"Idioma {lang} no disponible; usando {langs[0]}", file=sys.stderr)
        lang = langs[0]
    doc = fitz.open(args.file)
    chunks = []
    for number in range(doc.page_count):
        page = doc[number]
        pix = page.get_pixmap(dpi=args.dpi, alpha=False)
        text = await ocr_png(pix.tobytes("png"), lang)
        chunks.append(f"<!-- página {number + 1} -->\n{text.strip()}")
    doc.close()
    output = "\n\n".join(chunks) + "\n"
    if args.out:
        with open(args.out, "w", encoding="utf-8") as handle:
            handle.write(output)
        print(f"OCR guardado en {args.out} ({len(output)} chars)", file=sys.stderr)
    else:
        sys.stdout.write(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", nargs="?", help="PDF a procesar")
    parser.add_argument("--out", help="archivo de salida (default: stdout)")
    parser.add_argument("--dpi", type=int, default=200)
    parser.add_argument("--lang", default="es-ES")
    parser.add_argument("--check", action="store_true")
    asyncio.run(main_async(parser.parse_args()))


if __name__ == "__main__":
    main()
