import sys
from pypdf import PdfReader, PdfWriter

def update_pdf_metadata(pdf_path, metadata):
    reader = PdfReader(pdf_path)
    writer = PdfWriter()
    writer.append(reader)
    writer.add_metadata(metadata)
    with open(pdf_path, 'wb') as f:
        writer.write(f)
    print(f'Metadatos actualizados: {pdf_path}')

# Uso: python3 updatePdfMeta.py input.pdf "/Title=El Arte de Amar" "/Author=Erich Fromm"
if __name__ == '__main__':
    if len(sys.argv) < 3:
        print('Uso: python3 updatePdfMeta.py input.pdf "/Key=Value" ...')
        sys.exit(1)

    pdf_path = sys.argv[1]
    metadata = {}
    for arg in sys.argv[2:]:
        key, _, value = arg.partition('=')
        metadata[key] = value

    update_pdf_metadata(pdf_path, metadata)
