"""Common conversion port and result types."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol, runtime_checkable


class ConversionError(RuntimeError):
    """Raised when a document cannot be converted."""


@dataclass(frozen=True)
class ConversionResult:
    output: Path
    pages: int
    size_bytes: int


@runtime_checkable
class DocumentConverter(Protocol):
    source_ext: str
    target_ext: str

    def convert(self, source: Path, output: Path, **options) -> ConversionResult:
        """Convert source into output and return a small result summary."""
