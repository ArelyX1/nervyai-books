"""Converter registry: the Node layer only asks for (source, target)."""
from __future__ import annotations

from .base import ConversionError, ConversionResult, DocumentConverter
from .pdf_to_cbz import PdfToCbzConverter
from .pdf_to_epub import PdfToEpubConverter

CONVERTERS: dict[tuple[str, str], type[DocumentConverter]] = {
    (".pdf", ".cbz"): PdfToCbzConverter,
    (".pdf", ".epub"): PdfToEpubConverter,
}


def get_converter(source_ext: str, target_ext: str) -> DocumentConverter:
    key = (source_ext.lower(), target_ext.lower())
    try:
        return CONVERTERS[key]()
    except KeyError as exc:
        raise ConversionError(
            f"unsupported conversion: {source_ext} -> {target_ext}"
        ) from exc


__all__ = [
    "CONVERTERS",
    "ConversionError",
    "ConversionResult",
    "DocumentConverter",
    "get_converter",
]
