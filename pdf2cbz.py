#!/usr/bin/env python3
import argparse
import io
import os
import zipfile

import fitz  # PyMuPDF
from PIL import Image


def optimize_pix(pix, fmt="webp", quality=70, max_width=1600):
    """Render/convert pixmap to a smaller image bytes."""
    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    if max_width and img.width > max_width:
        ratio = max_width / float(img.width)
        img = img.resize((max_width, int(img.height * ratio)), Image.LANCZOS)
    buf = io.BytesIO()
    fmt_upper = "JPEG" if fmt.lower() == "jpg" else fmt.upper()
    save_kwargs = {"optimize": True}
    if fmt_upper in ("JPEG", "WEBP"):
        save_kwargs["quality"] = quality
        if fmt_upper == "JPEG":
            save_kwargs["progressive"] = True
    img.save(buf, format=fmt_upper, **save_kwargs)
    return buf.getvalue(), fmt.lower().replace("jpeg", "jpg")


def pdf_to_cbz(pdf_path, cbz_path, dpi=150, fmt="webp", quality=70, max_width=1600):
    doc = fitz.open(pdf_path)
    ext = "jpg" if fmt.lower() == "jpeg" else fmt.lower()
    with zipfile.ZipFile(cbz_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as cbz:
        total = len(doc)
        for i, page in enumerate(doc, start=1):
            # Render at controlled DPI then optionally downscale.
            zoom = dpi / 72.0
            mat = fitz.Matrix(zoom, zoom)
            pix = page.get_pixmap(matrix=mat, alpha=False)
            data, ext = optimize_pix(pix, fmt=fmt, quality=quality, max_width=max_width)
            cbz.writestr(f"{i:04d}.{ext}", data)
            print(f"[{i}/{total}] {i:04d}.{ext} ({len(data)/1024:.0f} KB)")
    doc.close()
    size_mb = os.path.getsize(cbz_path) / 1024 / 1024
    print(f"Creado: {cbz_path} ({size_mb:.2f} MB)")


def main():
    p = argparse.ArgumentParser(description="Convierte PDF a CBZ ligero (imágenes optimizadas).")
    p.add_argument("input", help="PDF de entrada")
    p.add_argument("output", nargs="?", help="CBZ de salida (por defecto: mismo nombre)")
    p.add_argument("--dpi", type=int, default=150, help="DPI de render (default: 150)")
    p.add_argument("--format", choices=["webp", "jpg", "png"], default="webp", help="Formato de imagen")
    p.add_argument("--quality", type=int, default=70, help="Calidad 1-95 para webp/jpg (default: 70)")
    p.add_argument("--max-width", type=int, default=1600, help="Ancho máximo px (0 = sin límite)")
    args = p.parse_args()

    out = args.output or os.path.splitext(args.input)[0] + ".cbz"
    pdf_to_cbz(args.input, out, dpi=args.dpi, fmt=args.format, quality=args.quality, max_width=args.max_width or 0)


if __name__ == "__main__":
    main()
