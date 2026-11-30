"""
Multilingual NLU normalization and database entity resolution helpers
for Hindi, Gujarati, and English commands.
"""
from __future__ import annotations

import re
from typing import Optional
from sqlalchemy.orm import Session

from app.models import Party, Product

_DIGIT_TRANS = str.maketrans("०१२३४५६७८९૦૧૨૩૪૫૬૭૮૯", "01234567890123456789")

_WORD_NUMBERS: dict[str, str] = {
    # English
    "half": "0.5", "one": "1", "two": "2", "three": "3", "four": "4",
    "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
    "ten": "10", "twelve": "12", "fifteen": "15", "twenty": "20",
    "twenty five": "25", "thirty": "30", "forty": "40", "fifty": "50",
    "hundred": "100", "thousand": "1000",
    # Hindi (Devanagari + Romanized)
    "आधा": "0.5", "आधे": "0.5", "aadha": "0.5",
    "डेढ़": "1.5", "dedh": "1.5",
    "ढाई": "2.5", "dhai": "2.5",
    "एक": "1", "ek": "1",
    "दो": "2", "do": "2",
    "तीन": "3", "teen": "3",
    "चार": "4", "char": "4",
    "पांच": "5", "पाँच": "5", "panch": "5", "paanch": "5",
    "छह": "6", "छः": "6", "chhah": "6", "che": "6",
    "सात": "7", "saat": "7",
    "आठ": "8", "aath": "8",
    "नौ": "9", "nau": "9",
    "दस": "10", "das": "10",
    "पंद्रह": "15", "pandrah": "15",
    "बीस": "20", "bees": "20",
    "पच्चीस": "25", "pachis": "25",
    "तीस": "30", "tees": "30",
    "चालीस": "40", "chalis": "40",
    "पचास": "50", "pachas": "50",
    "सौ": "100", "sau": "100",
    "हजार": "1000", "हज़ार": "1000", "hazaar": "1000", "hajar": "1000",
    # Gujarati
    "અડધો": "0.5", "અડધું": "0.5", "અડધા": "0.5",
    "દોઢ": "1.5", "અઢી": "2.5",
    "એક": "1", "બે": "2", "ત્રણ": "3", "ચાર": "4", "પાંચ": "5",
    "છ": "6", "સાત": "7", "આઠ": "8", "નવ": "9", "દસ": "10",
    "પંદર": "15", "વીસ": "20", "પચ્ચીસ": "25", "ત્રીસ": "30",
    "ચાલીસ": "40", "પચાસ": "50", "સો": "100", "હજાર": "1000",
}

_HONORIFIC_SUFFIXES = (
    "ભાઈ", "भाई", "bhai", "બેન", "बहन", "ben", "જી", "जी", "ji", "sir", "ji",
)

PRODUCT_ALIAS_GROUPS: list[tuple[str, ...]] = (
    ("potato", "potatoes", "aloo", "alu", "आलू", "बटाका", "બટાકા", "બટાટા", "bataka", "batata"),
    ("onion", "onions", "pyaz", "pyaaz", "प्याज", "પ્યાજ", "ડુંગળી", "કાંદા", "dungri", "kanda"),
    ("tomato", "tomatoes", "tamatar", "टमाटर", "ટમેટા", "ટમાટર", "tameta"),
    ("milk", "doodh", "dudh", "दूध", "દૂધ", "amul milk", "amul"),
    ("rice", "chawal", "chokha", "चावल", "ચોખા", "basmati"),
    ("sugar", "chini", "shakkar", "चीनी", "શક્કર", "ખાંડ", "khand"),
    ("oil", "tel", "तेल", "તેલ", "groundnut oil", "cooking oil"),
    ("wheat", "atta", "gehu", "गेहूं", "आटा", "ઘઉં", "લોટ", "lot"),
    ("dal", "daal", "toor dal", "दाल", "દાળ", "તુવેર દાળ"),
    ("tea", "chai", "chay", "चाय", "ચા"),
    ("salt", "namak", "mithu", "नमक", "મીઠું"),
    ("soap", "sabun", "साबुन", "સાબુ"),
    ("biscuit", "biscuits", "बिस्कुट", "બિસ્કિટ"),
)

# Phonetic transliteration table for Devanagari & Gujarati -> ASCII
_INDIC_MAP: dict[str, str] = {
    # Devanagari vowels & matras
    "अ": "a", "आ": "a", "ा": "a", "इ": "i", "ई": "i", "ि": "i", "ी": "i",
    "उ": "u", "ऊ": "u", "ु": "u", "ू": "u", "ए": "e", "ऐ": "ai", "े": "e", "ै": "ai",
    "ओ": "o", "औ": "au", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "्": "",
    # Devanagari consonants
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v",
    "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ड़": "d", "ज़": "z", "फ़": "f",
    # Gujarati vowels & matras
    "અ": "a", "આ": "a", "ા": "a", "ઇ": "i", "ઈ": "i", "િ": "i", "ી": "i",
    "ઉ": "u", "ઊ": "u", "ુ": "u", "ૂ": "u", "એ": "e", "ઐ": "ai", "ે": "e", "ૈ": "ai",
    "ઓ": "o", "ઔ": "au", "ો": "o", "ૌ": "au", "ં": "n", "ઁ": "n", "્": "",
    # Gujarati consonants
    "ક": "k", "ખ": "kh", "ગ": "g", "ઘ": "gh", "ચ": "ch", "છ": "chh", "જ": "j", "ઝ": "jh",
    "ટ": "t", "ઠ": "th", "ડ": "d", "ઢ": "dh", "ણ": "n", "ત": "t", "થ": "th", "દ": "d", "ધ": "dh", "ન": "n",
    "પ": "p", "ફ": "ph", "બ": "b", "ભ": "bh", "મ": "m", "ય": "y", "ર": "r", "લ": "l", "વ": "v",
    "શ": "sh", "ષ": "sh", "સ": "s", "હ": "h", "ળ": "l",
}


def normalize_multilingual_numbers(text: str) -> str:
    """Convert Gujarati/Devanagari digits and number words to ASCII digits."""
    if not text:
        return ""
    out = text.translate(_DIGIT_TRANS)
    # Replace longest multi-word number phrases first
    for word in sorted(_WORD_NUMBERS.keys(), key=len, reverse=True):
        val = _WORD_NUMBERS[word]
        # Match whole token (whitespace or punctuation bounded, works for Indic scripts too)
        pattern = rf"(?<!\w){re.escape(word)}(?!\w)"
        out = re.sub(pattern, val, out, flags=re.IGNORECASE)
    return out


def indic_to_latin(text: str) -> str:
    """Phonetic transliteration of Devanagari/Gujarati text into lowercase ASCII."""
    if not text:
        return ""
    chars = [_INDIC_MAP.get(ch, ch) for ch in text.strip()]
    joined = "".join(chars).lower()
    joined = re.sub(r"[^a-z0-9\s]", " ", joined)
    return re.sub(r"\s+", " ", joined).strip()


def _consonant_skeleton(ascii_text: str) -> str:
    return re.sub(r"[aeiouh\s]", "", ascii_text.lower())


def strip_honorifics(name: str) -> str:
    """Strip common Indian honorifics like भाई, ભાઈ, bhai, ben, ji from party names."""
    cleaned = (name or "").strip()
    for suf in _HONORIFIC_SUFFIXES:
        if cleaned.lower().endswith(suf.lower()) and len(cleaned) > len(suf) + 1:
            cleaned = cleaned[: -len(suf)].strip()
    # Also strip trailing 'ne'/'ko' postpositions if accidentally attached
    for post in ("ને", "ने", " को", " ने"):
        if cleaned.endswith(post) and len(cleaned) > len(post) + 1:
            cleaned = cleaned[: -len(post)].strip()
    return cleaned


def resolve_party_entity(
    db: Session,
    bid: int,
    party_name: Optional[str],
    expected_type: Optional[str] = None,
) -> dict:
    """
    Resolve a spoken/written party name (Hindi, Gujarati, or English) against
    the active business's Party table. Never creates duplicates silently.
    """
    if not party_name or not party_name.strip() or not bid or bid <= 0:
        return {"status": "not_found", "matches": []}

    raw_clean = strip_honorifics(party_name)
    needle_lower = raw_clean.casefold()
    needle_latin = indic_to_latin(raw_clean)
    needle_skel = _consonant_skeleton(needle_latin)

    q = db.query(Party).filter(Party.business_id == bid)
    all_parties = q.all()
    if expected_type:
        typed = [p for p in all_parties if (p.party_type or "").lower() == expected_type.lower()]
        pool = typed if typed else all_parties
    else:
        pool = all_parties

    exact: list[Party] = []
    partial: list[Party] = []
    phonetic: list[Party] = []

    for p in pool:
        p_lower = p.name.strip().casefold()
        p_latin = indic_to_latin(p.name)
        p_skel = _consonant_skeleton(p_latin)

        if p_lower == needle_lower or (needle_latin and p_latin == needle_latin):
            exact.append(p)
        elif (
            needle_lower in p_lower
            or p_lower in needle_lower
            or (needle_latin and (needle_latin in p_latin or p_latin in needle_latin))
        ):
            partial.append(p)
        elif needle_skel and len(needle_skel) >= 3 and (
            needle_skel in p_skel
            or p_skel in needle_skel
            or any(
                len(_consonant_skeleton(tok)) >= 3 and _consonant_skeleton(tok) in p_skel
                for tok in needle_latin.split()
            )
        ):
            phonetic.append(p)

    candidates = exact or partial or phonetic
    if len(candidates) == 1:
        return {"status": "resolved", "party": candidates[0], "matches": candidates}
    if len(candidates) > 1:
        return {
            "status": "ambiguous",
            "matches": [{"id": p.id, "name": p.name, "party_type": p.party_type} for p in candidates[:5]],
        }
    return {"status": "not_found", "matches": []}


def resolve_product_entity(
    db: Session,
    bid: int,
    product_name: Optional[str],
) -> dict:
    """
    Resolve a spoken/written product name (including Hindi/Gujarati aliases)
    against the active business's Product table.
    """
    if not product_name or not product_name.strip() or not bid or bid <= 0:
        return {"status": "not_found", "matches": []}

    needle = product_name.strip().casefold()
    needle_latin = indic_to_latin(product_name)

    # Expand multilingual aliases
    search_terms = {needle}
    if needle_latin:
        search_terms.add(needle_latin)
    for group in PRODUCT_ALIAS_GROUPS:
        if any(alias in needle or needle in alias or (needle_latin and alias in needle_latin) for alias in group):
            search_terms.update(group)

    products = db.query(Product).filter(Product.business_id == bid).all()
    exact: list[Product] = []
    partial: list[Product] = []

    for prod in products:
        pname = prod.name.strip().casefold()
        psku = (prod.sku or "").strip().casefold()
        if pname in search_terms or (psku and psku in search_terms):
            exact.append(prod)
        elif any(term in pname or pname in term for term in search_terms if len(term) >= 2):
            partial.append(prod)

    candidates = exact or partial
    if len(candidates) == 1:
        return {"status": "resolved", "product": candidates[0], "matches": candidates}
    if len(candidates) > 1:
        return {
            "status": "ambiguous",
            "matches": [
                {
                    "id": p.id,
                    "name": p.name,
                    "selling_price": float(p.selling_price or 0),
                    "unit": p.unit,
                    "stock_qty": float(p.stock_qty or 0),
                }
                for p in candidates[:5]
            ],
        }
    return {"status": "not_found", "matches": []}
