import fitz, zipfile, os

def pdf_to_cbz(pdf_path, cbz_path):
    doc = fitz.open(pdf_path)
    with zipfile.ZipFile(cbz_path, 'w', zipfile.ZIP_STORED) as cbz:
        for i, page in enumerate(doc):
            pix = page.get_pixmap(dpi=200)
            cbz.writestr(f"{i+1:04d}.png", pix.tobytes("png"))
    doc.close()
    print(f'Creado: {cbz_path} ({os.path.getsize(cbz_path)/1024/1024:.1f} MB)')

# Uso: python3 pdf2cbz.py input.pdf output.cbz
