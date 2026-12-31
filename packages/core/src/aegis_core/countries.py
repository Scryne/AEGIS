"""Ülke adından ISO 3166-1 alpha-2 koduna — küçük, bağımsız tablo.

Tarama motoru ülkeyi iki harfli kodla karşılaştırır. Yanlış kod, doğru eşleşmenin skorunu
düşürür; bu yüzden tanınmayan ad **tahmin edilmez** (ilk iki harf alınmaz), ``None`` döner.
"""

from __future__ import annotations

from aegis_core.screening.normalization import canonicalize, to_ascii

_ISO2_TEXT = """
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ
BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM
DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS
GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN
KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ
MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM
PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV
SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI
VN VU WF WS XK YE YT ZA ZM ZW
"""
ISO2 = frozenset(_ISO2_TEXT.split())

_NAMES: dict[str, str] = {
    "TR": "türkiye|türkiye cumhuriyeti|turkey|tur|tc|türk|t c",
    "DE": "almanya|germany|deutschland|deu|ger|alman",
    "GB": "birleşik krallık|ingiltere|united kingdom|great britain|uk|gbr|england|ingiliz",
    "US": "abd|amerika|amerika birleşik devletleri|usa|united states|united states of america",
    "FR": "fransa|france|fra", "IT": "italya|italy|ita", "ES": "ispanya|spain|esp",
    "NL": "hollanda|netherlands|nld", "BE": "belçika|belgium|bel", "AT": "avusturya|austria|aut",
    "CH": "isviçre|switzerland|che", "SE": "isveç|sweden|swe", "NO": "norveç|norway|nor",
    "DK": "danimarka|denmark|dnk", "FI": "finlandiya|finland|fin", "IE": "irlanda|ireland|irl",
    "PT": "portekiz|portugal|prt", "GR": "yunanistan|greece|grc", "PL": "polonya|poland|pol",
    "CZ": "çekya|çek cumhuriyeti|czechia|czech republic|cze", "SK": "slovakya|slovakia|svk",
    "HU": "macaristan|hungary|hun", "RO": "romanya|romania|rou", "BG": "bulgaristan|bulgaria|bgr",
    "RS": "sırbistan|serbia|srb", "HR": "hırvatistan|croatia|hrv", "SI": "slovenya|slovenia|svn",
    "BA": "bosna hersek|bosna|bosnia and herzegovina|bih", "ME": "karadağ|montenegro|mne",
    "MK": "kuzey makedonya|makedonya|north macedonia|mkd", "AL": "arnavutluk|albania|alb",
    "XK": "kosova|kosovo", "MD": "moldova|mda", "UA": "ukrayna|ukraine|ukr",
    "BY": "belarus|beyaz rusya|blr", "RU": "rusya|rusya federasyonu|russia|russian federation|rus",
    "GE": "gürcistan|georgia|geo", "AM": "ermenistan|armenia|arm",
    "AZ": "azerbaycan|azerbaijan|aze", "KZ": "kazakistan|kazakhstan|kaz",
    "UZ": "özbekistan|uzbekistan|uzb", "TM": "türkmenistan|turkmenistan|tkm",
    "KG": "kırgızistan|kyrgyzstan|kgz", "TJ": "tacikistan|tajikistan|tjk",
    "IR": "iran|iran islam cumhuriyeti|irn", "IQ": "irak|iraq|irq",
    "SY": "suriye|suriye arap cumhuriyeti|syria|syr", "LB": "lübnan|lebanon|lbn",
    "IL": "israil|israel|isr", "PS": "filistin|palestine|pse", "JO": "ürdün|jordan|jor",
    "SA": "suudi arabistan|saudi arabia|sau", "QA": "katar|qatar|qat", "KW": "kuveyt|kuwait|kwt",
    "AE": "birleşik arap emirlikleri|bae|dubai|united arab emirates|uae|are",
    "BH": "bahreyn|bahrain|bhr", "OM": "umman|oman|omn", "YE": "yemen|yem",
    "EG": "mısır|egypt|egy", "LY": "libya|lby", "TN": "tunus|tunisia|tun",
    "DZ": "cezayir|algeria|dza", "MA": "fas|morocco|mar", "SD": "sudan|sdn",
    "SO": "somali|somalia|som", "ET": "etiyopya|ethiopia|eth", "NG": "nijerya|nigeria|nga",
    "KE": "kenya|ken", "ZA": "güney afrika|south africa|zaf", "AF": "afganistan|afghanistan|afg",
    "PK": "pakistan|pak", "IN": "hindistan|india|ind", "BD": "bangladeş|bangladesh|bgd",
    "CN": "çin|çin halk cumhuriyeti|china|chn", "HK": "hong kong|hkg", "TW": "tayvan|taiwan|twn",
    "JP": "japonya|japan|jpn", "KR": "güney kore|south korea|kor",
    "KP": "kuzey kore|north korea|prk", "SG": "singapur|singapore|sgp",
    "MY": "malezya|malaysia|mys", "ID": "endonezya|indonesia|idn", "TH": "tayland|thailand|tha",
    "VN": "vietnam|vnm", "PH": "filipinler|philippines|phl", "AU": "avustralya|australia|aus",
    "NZ": "yeni zelanda|new zealand|nzl", "CA": "kanada|canada|can", "MX": "meksika|mexico|mex",
    "BR": "brezilya|brazil|bra", "AR": "arjantin|argentina|arg", "CO": "kolombiya|colombia|col",
    "VE": "venezuela|ven", "CU": "küba|cuba|cub", "PA": "panama|pan",
    "CY": "kıbrıs|güney kıbrıs|cyprus|cyp", "MT": "malta|mlt",
    "LU": "lüksemburg|luxembourg|lux", "LI": "lihtenştayn|liechtenstein|lie",
    "EE": "estonya|estonia|est", "LV": "letonya|latvia|lva", "LT": "litvanya|lithuania|ltu",
    "IS": "izlanda|iceland|isl", "VG": "britanya virjin adaları|british virgin islands|bvi|vgb",
    "KY": "cayman adaları|cayman islands|cym", "SC": "seyşeller|seychelles|syc",
}  # fmt: skip


def _key(text: str) -> str:
    return to_ascii(canonicalize(text))


_BY_NAME = {_key(name): code for code, names in _NAMES.items() for name in names.split("|")}


def country_code(value: str | None) -> str | None:
    """``"Almanya"`` / ``"de"`` / ``"DEU"`` → ``"DE"``; tanınmıyorsa ``None``."""
    text = (value or "").strip()
    if not text:
        return None
    # Kodda Türkçe büyük harf kuralı uygulanmaz: "it" → "IT", "İT" değil.
    code = to_ascii(text).upper()
    if code in ISO2:
        return code
    return _BY_NAME.get(_key(text))
