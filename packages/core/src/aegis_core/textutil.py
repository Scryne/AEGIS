"""Belge çıktısı için metin temizliği (PDF/Word)."""

from __future__ import annotations

import dataclasses
import re
from typing import Any, cast

# XML 1.0'ın kabul etmediği karakterler: OCR'dan ya da yapıştırılan metinden gelir, Word
# çıktısını istisnayla düşürürdü. Sekme ve satır sonu kalır.
_XML_ILLEGAL = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]")


def strip_illegal(text: str) -> str:
    return _XML_ILLEGAL.sub("", text)


def clean_tree[T](value: T) -> T:
    """Metinleri iç içe dataclass/liste/sözlük içinde temizler; diğer değerlere dokunmaz."""
    source: Any = value
    cleaned: Any = value
    if type(source) is str:  # StrEnum üyeleri olduğu gibi kalır
        cleaned = strip_illegal(source)
    elif dataclasses.is_dataclass(value) and not isinstance(value, type):
        cleaned = dataclasses.replace(
            value,
            **{f.name: clean_tree(getattr(value, f.name)) for f in dataclasses.fields(value)},
        )
    elif type(source) is dict:
        cleaned = {k: clean_tree(v) for k, v in source.items()}
    elif type(source) in (list, tuple):
        cleaned = type(source)(clean_tree(v) for v in source)
    return cast(T, cleaned)
