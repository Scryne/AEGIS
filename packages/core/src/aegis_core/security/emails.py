"""E-posta adresinin tek saklama ve karşılaştırma biçimi.

Adresler büyük-küçük harf duyarsız karşılaştırılır: "Ali@ofis.example" ile kaydolan kişi
"ali@ofis.example" ile girebilmeli, aynı adres iki hesap açamamalıdır.
"""

from __future__ import annotations


def normalize_email(value: str) -> str:
    """Kırpılmış, küçük harfli adres (kayıt, giriş, sıfırlama ve davet aynı biçimi kullanır)."""
    return value.strip().lower()
