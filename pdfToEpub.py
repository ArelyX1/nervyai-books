import sys, os
from PyPDF2 import PdfReader
from ebooklib import epub

def pdf_to_epub(pdf_path, epub_path):
    reader = PdfReader(pdf_path)
    book = epub.EpubBook()
    title = os.path.splitext(os.path.basename(pdf_path))[0]
    book.set_identifier(f'pdf-{title}')
    book.set_title(title)
    book.set_language('es')
    book.add_author('Nombre del Autor')
    chapters = []
    for i, page in enumerate(reader.pages):
        text = page.extract_text() or ''
        ch = epub.EpubHtml(title=f'Page {i+1}', file_name=f'page_{i+1}.xhtml', lang='es')
        ch.content = f'<html><body><h1>Page {i+1}</h1><p>{text.replace(chr(10), "<br/>")}</p></body></html>'
        chapters.append(ch)
        book.add_item(ch)
    book.toc = chapters
    book.add_item(epub.EpubNcx())
    book.add_item(epub.EpubNav())
    book.spine = ['nav'] + chapters
    epub.write_epub(epub_path, book)
    print(f'Creado: {epub_path}')

# Uso: python3 pdfToEpub.py input.pdf output.epub

pdf_to_epub(sys.argv[1], sys.argv[2])
