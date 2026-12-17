"""PDF -> fixed-layout EPUB 3 adapter.

Each PDF page becomes one XHTML page with a rendered JPEG and an invisible,
selectable text overlay built from PyMuPDF word boxes. This keeps the reading
experience close to the original PDF while producing a real EPUB container.
"""
from __future__ import annotations

import argparse
import html
import io
import sys
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from .base import ConversionError, ConversionResult

CONTAINER_XML = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"""

STYLES = """body { margin: 0; padding: 0; background: #fff; }
.page { position: relative; margin: 0; padding: 0; overflow: hidden; }
.page > img { display: block; width: 100%; height: 100%; object-fit: fill; }
.overlay { position: absolute; inset: 0; pointer-events: none; }
.overlay span {
  position: absolute; margin: 0; padding: 0; line-height: 1;
  white-space: pre; color: transparent; -webkit-text-fill-color: transparent;
  pointer-events: auto; user-select: text; -webkit-user-select: text;
}
"""


class PdfToEpubConverter:
    source_ext = ".pdf"
    target_ext = ".epub"

    def _auto_dpi(self, doc, target_width: int = 1400) -> int:
        page = doc.load_page(0)
        width = float(page.rect.width) or 612.0
        return max(100, min(300, int(target_width / width * 72)))

    @staticmethod
    def _overlay(words, page_width: float, page_height: float, image_width: int, image_height: int) -> str:
        if not words or page_width <= 0 or page_height <= 0:
            return ""
        scale_x = image_width / page_width
        scale_y = image_height / page_height
        parts = []
        for word in words:
            x0, y0, x1, y1, text = word[:5]
            text = str(text)
            if not text.strip():
                continue
            left = x0 * scale_x
            top = y0 * scale_y
            width = max(0.5, (x1 - x0) * scale_x)
            height = max(1.0, (y1 - y0) * scale_y)
            font = max(6.0, height * 0.9)
            parts.append(
                f'<span style="left:{left:.2f}px;top:{top:.2f}px;'
                f'width:{width:.2f}px;height:{height:.2f}px;'
                f'font-size:{font:.2f}px">{html.escape(text)}</span>'
            )
        return '<div class="overlay">' + "".join(parts) + "</div>"

    def convert(
        self,
        source: Path,
        output: Path,
        *,
        dpi: int | None = None,
        quality: int = 85,
        max_width: int = 1400,
        language: str = "en",
        title: str | None = None,
        **_: object,
    ) -> ConversionResult:
        import fitz
        from PIL import Image

        source = Path(source)
        output = Path(output)
        if not source.is_file():
            raise ConversionError(f"input not found: {source}")

        try:
            doc = fitz.open(str(source))
        except Exception as exc:
            raise ConversionError(f"cannot open PDF: {exc}") from exc

        book_title = title or source.stem
        book_id = str(uuid.uuid4())
        modified = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        page_items: list[tuple[int, str]] = []

        try:
            total = doc.page_count
            if total <= 0:
                raise ConversionError("PDF has no pages")
            chosen_dpi = dpi or self._auto_dpi(doc, target_width=max_width)
            scale = chosen_dpi / 72.0
            output.parent.mkdir(parents=True, exist_ok=True)

            with zipfile.ZipFile(output, "w") as archive:
                # EPUB requires the mimetype entry first and uncompressed.
                archive.writestr(
                    "mimetype",
                    "application/epub+zip",
                    compress_type=zipfile.ZIP_STORED,
                )
                archive.writestr(
                    "META-INF/container.xml",
                    CONTAINER_XML,
                    compress_type=zipfile.ZIP_DEFLATED,
                )
                archive.writestr(
                    "OEBPS/styles.css",
                    STYLES,
                    compress_type=zipfile.ZIP_DEFLATED,
                )

                for index in range(total):
                    page_number = index + 1
                    page = doc.load_page(index)
                    try:
                        pix = page.get_pixmap(
                            matrix=fitz.Matrix(scale, scale),
                            alpha=False,
                            colorspace=fitz.csRGB,
                        )
                        image = Image.frombytes(
                            "RGB", (pix.width, pix.height), pix.samples
                        )
                        if max_width and image.width > max_width:
                            ratio = max_width / float(image.width)
                            image = image.resize(
                                (max_width, max(1, int(image.height * ratio))),
                                Image.LANCZOS,
                            )
                        buffer = io.BytesIO()
                        image.save(
                            buffer,
                            format="JPEG",
                            quality=quality,
                            optimize=True,
                            progressive=True,
                        )
                        image_name = f"page_{page_number:03d}.jpg"
                        archive.writestr(
                            f"OEBPS/images/{image_name}",
                            buffer.getvalue(),
                            compress_type=zipfile.ZIP_STORED,
                        )

                        words = page.get_text("words")
                        overlay = self._overlay(
                            words,
                            float(page.rect.width),
                            float(page.rect.height),
                            image.width,
                            image.height,
                        )
                        xhtml_name = f"page_{page_number:03d}.xhtml"
                        xhtml = (
                            '<?xml version="1.0" encoding="utf-8"?>\n'
                            "<!DOCTYPE html>\n"
                            f'<html xmlns="http://www.w3.org/1999/xhtml" lang="{html.escape(language)}">\n'
                            f"<head><title>Page {page_number}</title>"
                            '<link rel="stylesheet" type="text/css" href="styles.css"/>'
                            "</head>\n<body>\n"
                            f'<article class="page" style="width:{image.width}px;height:{image.height}px">\n'
                            f'<img src="images/{image_name}" alt="Page {page_number}"/>\n'
                            f"{overlay}\n"
                            "</article>\n</body>\n</html>\n"
                        )
                        archive.writestr(
                            f"OEBPS/{xhtml_name}",
                            xhtml,
                            compress_type=zipfile.ZIP_DEFLATED,
                        )
                        page_items.append((page_number, xhtml_name))
                    except ConversionError:
                        raise
                    except Exception as exc:
                        raise ConversionError(
                            f"page {page_number}/{total}: {exc}"
                        ) from exc

                    if page_number % 10 == 0 or page_number == total:
                        print(
                            f"[epub] {page_number}/{total} pages",
                            file=sys.stderr,
                            flush=True,
                        )

                nav_items = "".join(
                    f'<li><a href="{name}">Page {number}</a></li>'
                    for number, name in page_items
                )
                nav = (
                    '<?xml version="1.0" encoding="utf-8"?>\n'
                    '<!DOCTYPE html>\n'
                    '<html xmlns="http://www.w3.org/1999/xhtml" '
                    'xmlns:epub="http://www.idpf.org/2007/ops" lang="en">\n'
                    "<head><title>Contents</title></head><body>\n"
                    '<nav epub:type="toc" id="toc"><h1>Contents</h1>'
                    f"<ol>{nav_items}</ol></nav>\n"
                    "</body></html>\n"
                )
                archive.writestr(
                    "OEBPS/nav.xhtml", nav, compress_type=zipfile.ZIP_DEFLATED
                )

                manifest_pages = "".join(
                    f'<item id="page_{number}" href="{name}" '
                    'media-type="application/xhtml+xml"/>'
                    for number, name in page_items
                )
                manifest_images = "".join(
                    f'<item id="img_{number}" href="images/page_{number:03d}.jpg" '
                    'media-type="image/jpeg"/>'
                    for number, _ in page_items
                )
                spine = "".join(
                    f'<itemref idref="page_{number}"/>'
                    for number, _ in page_items
                )
                opf = (
                    '<?xml version="1.0" encoding="utf-8"?>\n'
                    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" '
                    'unique-identifier="uid">\n'
                    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n'
                    f'<dc:identifier id="uid">{book_id}</dc:identifier>\n'
                    f"<dc:title>{html.escape(book_title)}</dc:title>\n"
                    f"<dc:language>{html.escape(language)}</dc:language>\n"
                    f'<meta property="dcterms:modified">{modified}</meta>\n'
                    '<meta property="rendition:layout">pre-paginated</meta>\n'
                    '<meta property="rendition:orientation">auto</meta>\n'
                    '<meta property="rendition:spread">auto</meta>\n'
                    "</metadata>\n<manifest>\n"
                    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n'
                    '<item id="css" href="styles.css" media-type="text/css"/>\n'
                    f"{manifest_pages}\n{manifest_images}\n"
                    "</manifest>\n"
                    f"<spine>{spine}</spine>\n</package>\n"
                )
                archive.writestr(
                    "OEBPS/content.opf",
                    opf,
                    compress_type=zipfile.ZIP_DEFLATED,
                )
        finally:
            doc.close()

        with zipfile.ZipFile(output) as archive:
            names = set(archive.namelist())
        if "OEBPS/content.opf" not in names or "OEBPS/nav.xhtml" not in names:
            raise ConversionError("EPUB validation failed: missing package files")
        return ConversionResult(
            output=output, pages=len(page_items), size_bytes=output.stat().st_size
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Convert PDF to fixed-layout EPUB")
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--dpi", type=int, default=None)
    parser.add_argument("--quality", type=int, default=85)
    parser.add_argument("--max-width", type=int, default=1400)
    parser.add_argument("--lang", default="en")
    parser.add_argument("--title", default=None)
    args = parser.parse_args(argv)

    output = args.output or args.input.with_suffix(".epub")
    result = PdfToEpubConverter().convert(
        args.input,
        output,
        dpi=args.dpi,
        quality=args.quality,
        max_width=args.max_width,
        language=args.lang,
        title=args.title,
    )
    print(
        f"created {result.output} ({result.pages} pages, "
        f"{result.size_bytes / 1024 / 1024:.2f} MB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
