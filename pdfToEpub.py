#!/usr/bin/env python3
import argparse
import html
import os
import sys

from ebooklib import epub
from pypdf import PdfReader


def pdf_to_epub(pdf_path, epub_path, title=None, author="Unknown", language="es", max_pages=None):
    reader = PdfReader(pdf_path)
    book = epub.EpubBook()
    title = title or os.path.splitext(os.path.basename(pdf_path))[0]
    book.set_identifier(f"pdf-{os.path.basename(pdf_path)}")
    book.set_title(title)
    book.set_language(language)
    book.add_author(author)

    # Lightweight CSS to keep EPUB small/readable.
    style = "body{font-family:serif;line-height:1.4;margin:1em;} p{margin:0 0 .8em 0;white-space:pre-wrap;}"
    css = epub.EpubItem(uid="style", file_name="style.css", media_type="text/css", content=style.encode("utf-8"))
    book.add_item(css)

    chapters = []
    total = len(reader.pages)
    limit = min(total, max_pages) if max_pages else total
    for i in range(limit):
        try:
            text = (reader.pages[i].extract_text() or "").strip()
        except Exception:
            text = ""
        if not text:
            text = "[Página sin texto extraíble]"
        safe = html.escape(text)
        ch = epub.EpubHtml(title=f"Página {i+1}", file_name=f"page_{i+1}.xhtml", lang=language)
        ch.content = (
            f'<?xml version="1.0" encoding="utf-8"?>'
            f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{html.escape(title)}</title>'
            f'<link rel="stylesheet" type="text/css" href="style.css"/></head>'
            f'<body><h2>Página {i+1}</h2><p>{safe}</p></body></html>'
        ).encode("utf-8")
        ch.add_item(css)
        chapters.append(ch)
        book.add_item(ch)
        if (i + 1) % 25 == 0 or i + 1 == limit:
            print(f"[{i+1}/{limit}] páginas procesadas")

    book.toc = tuple(chapters)
    book.add_item(epub.EpubNcx())
    book.add_item(epub.EpubNav())
    book.spine = ["nav"] + chapters

    # write_epub compresses; this produces a much lighter file than image-based PDF.
    epub.write_epub(epub_path, book, {"epub3_pages": False})
    size_mb = os.path.getsize(epub_path) / 1024 / 1024
    print(f"Creado: {epub_path} ({size_mb:.2f} MB)")


def main():
    p = argparse.ArgumentParser(description="Convierte PDF (texto) a EPUB ligero.")
    p.add_argument("input")
    p.add_argument("output", nargs="?")
    p.add_argument("--title")
    p.add_argument("--author", default="Unknown")
    p.add_argument("--lang", default="es")
    p.add_argument("--max-pages", type=int, default=None)
    args = p.parse_args()
    out = args.output or os.path.splitext(args.input)[0] + ".epub"
    pdf_to_epub(args.input, out, title=args.title, author=args.author, language=args.lang, max_pages=args.max_pages)


if __name__ == "__main__":
    main()
