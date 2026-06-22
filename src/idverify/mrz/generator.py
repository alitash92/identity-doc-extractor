"""TD3 MRZ generator — check digits correct *by construction*.

This is the hero artifact of the repo: the machine-readable zone shown in the
demo UI, the fixtures, and the API responses is never hand-typed. It is
emitted by this generator, so every check digit is computed with the ICAO
9303 7-3-1 algorithm rather than asserted.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from .checksum import TD3_LINE_LENGTH, check_digit

_ALLOWED = re.compile(r"^[A-Z0-9<]*$")


def _sanitize(text: str) -> str:
    """Uppercase and transliterate to the MRZ character set."""
    out = text.upper().replace(" ", "<").replace("-", "<").replace("'", "")
    if not _ALLOWED.match(out):
        raise ValueError(f"cannot encode in MRZ charset: {text!r}")
    return out


def _pad(text: str, width: int) -> str:
    if len(text) > width:
        raise ValueError(f"field {text!r} exceeds {width} chars")
    return text.ljust(width, "<")


@dataclass(frozen=True)
class TD3Document:
    """Visual-zone facts a TD3 MRZ is generated from."""

    doc_type: str            # "P" for passport
    issuing_country: str     # 3-letter ICAO code, e.g. "UTO" (specimen)
    surname: str
    given_names: str
    document_number: str
    nationality: str         # 3-letter ICAO code
    birth_date: str          # YYMMDD
    sex: str                 # "M", "F" or "<"
    expiry_date: str         # YYMMDD
    personal_number: str = ""


@dataclass(frozen=True)
class TD3MRZ:
    line1: str
    line2: str

    def as_text(self) -> str:
        return f"{self.line1}\n{self.line2}"


def generate_td3(doc: TD3Document) -> TD3MRZ:
    """Build both 44-character TD3 lines with computed check digits."""
    # ---- line 1: document type, issuing state, name field (39 chars)
    names = _sanitize(doc.surname) + "<<" + _sanitize(doc.given_names)
    line1 = _pad(doc.doc_type.upper(), 1) + "<" + _sanitize(doc.issuing_country) + _pad(names, 39)

    # ---- line 2: number, nationality, dates, sex, personal number + 5 CDs
    number = _pad(_sanitize(doc.document_number), 9)
    personal = _pad(_sanitize(doc.personal_number), 14)
    if not re.fullmatch(r"\d{6}", doc.birth_date):
        raise ValueError("birth_date must be YYMMDD")
    if not re.fullmatch(r"\d{6}", doc.expiry_date):
        raise ValueError("expiry_date must be YYMMDD")
    if doc.sex not in ("M", "F", "<"):
        raise ValueError("sex must be M, F or <")

    line2 = (
        number
        + str(check_digit(number))
        + _sanitize(doc.nationality)
        + doc.birth_date
        + str(check_digit(doc.birth_date))
        + doc.sex
        + doc.expiry_date
        + str(check_digit(doc.expiry_date))
        + personal
        + str(check_digit(personal))
    )
    composite_data = line2[0:10] + line2[13:20] + line2[21:43]
    line2 += str(check_digit(composite_data))

    assert len(line1) == TD3_LINE_LENGTH, f"line1 length {len(line1)}"
    assert len(line2) == TD3_LINE_LENGTH, f"line2 length {len(line2)}"
    return TD3MRZ(line1=line1, line2=line2)


# ICAO 9303 specimen document used across fixtures, demo and UI.
# UTO / "Utopia" is the official ICAO specimen issuing-state convention.
SPECIMEN_JULIA_CARTER = TD3Document(
    doc_type="P",
    issuing_country="UTO",
    surname="CARTER",
    given_names="JULIA MAE",
    document_number="X4815162",
    nationality="UTO",
    birth_date="910314",
    sex="F",
    expiry_date="270722",
    personal_number="",
)
