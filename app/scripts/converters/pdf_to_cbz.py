"""PDF -> CBZ adapter.

Rasterizes each PDF page with PyMuPDF and stores the JPEGs in a CBZ zip.
The auto-DPI idea and the per-page rendering approach were reviewed from
r45635/pdf-to-cbz-converter (MIT, Vincent Cruvellier); this implementation is
kept small and streaming so it fits the manager container.
"""
from __future__ import annotations

import argparse
import io
import sys
import zipfile
from pathlib import Path

from .base import ConversionError, ConversionResult


class PdfToCbzConverter:
    source_ext = ".pdf"
    target_ext = ".cbz"

    def _auto_dpi(self, doc, target_width: int = 1800) -> int:
        page = doc.load_page(0)
        width = float(page.rect.width) or 612.0
        return max(100, min(300, int(target_width / width * 72)))

    def convert(
        self,
        source: Path,
        output: Path,
        *,
        dpi: int | None = None,
        quality: int = 82,
        max_width: int = 1800,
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

        try:
            total = doc.page_count
            if total <= 0:
                raise ConversionError("PDF has no pages")
            chosen_dpi = dpi or self._auto_dpi(doc, target_width=max_width)
            scale = chosen_dpi / 72.0
            output.parent.mkdir(parents=True, exist_ok=True)

            with zipfile.ZipFile(
                output, "w", compression=zipfile.ZIP_STORED
            ) as archive:
                for index in range(total):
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
                        archive.writestr(
                            f"{index + 1:04d}.jpg", buffer.getvalue()
                        )
                    except Exception as exc:
                        raise ConversionError(
                            f"page {index + 1}/{total}: {exc}"
                        ) from exc

                    if (index + 1) % 10 == 0 or index + 1 == total:
                        print(
                            f"[cbz] {index + 1}/{total} pages",
                            file=sys.stderr,
                            flush=True,
                        )
        finally:
            doc.close()

        with zipfile.ZipFile(output) as archive:
            names = archive.namelist()
        if len(names) != total:
            raise ConversionError(
                f"CBZ validation failed: {len(names)} entries for {total} pages"
            )
        return ConversionResult(
            output=output, pages=total, size_bytes=output.stat().st_size
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Convert PDF to CBZ")
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path, nargs="?")
    parser.add_argument("--dpi", type=int, default=None)
    parser.add_argument("--quality", type=int, default=82)
    parser.add_argument("--max-width", type=int, default=1800)
    args = parser.parse_args(argv)

    output = args.output or args.input.with_suffix(".cbz")
    result = PdfToCbzConverter().convert(
        args.input,
        output,
        dpi=args.dpi,
        quality=args.quality,
        max_width=args.max_width,
    )
    print(
        f"created {result.output} ({result.pages} pages, "
        f"{result.size_bytes / 1024 / 1024:.2f} MB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
