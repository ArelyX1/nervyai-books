#!/usr/bin/env python3
import argparse
import sys
from pypdf import PdfReader, PdfWriter


def update_pdf_metadata(pdf_path, metadata, output=None):
    reader = PdfReader(pdf_path)
    writer = PdfWriter()
    writer.append(reader)
    # preserve existing metadata where possible
    existing = reader.metadata or {}
    merged = {**{k: str(v) for k, v in existing.items() if v is not None}, **metadata}
    writer.add_metadata(merged)
    target = output or pdf_path
    with open(target, "wb") as f:
        writer.write(f)
    print(f"Metadatos actualizados: {target}")


def parse_meta(items):
    metadata = {}
    for arg in items:
        if "=" not in arg:
            raise ValueError(f"Formato inválido: {arg}. Usa /Clave=Valor o Clave=Valor")
        key, value = arg.split("=", 1)
        key = key.strip()
        if not key.startswith("/"):
            key = "/" + key
        metadata[key] = value.strip()
    return metadata


def main():
    p = argparse.ArgumentParser(description="Actualiza metadatos PDF.")
    p.add_argument("input")
    p.add_argument("meta", nargs="+", help='Ej: "/Title=Mi libro" "/Author=Autor"')
    p.add_argument("-o", "--output", help="Archivo de salida (por defecto sobrescribe)")
    args = p.parse_args()
    metadata = parse_meta(args.meta)
    update_pdf_metadata(args.input, metadata, output=args.output)


if __name__ == "__main__":
    main()
