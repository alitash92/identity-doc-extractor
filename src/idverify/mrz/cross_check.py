"""MRZ <-> visual-zone cross-validation.

OCR engines make single-character mistakes; so do laminate glare and worn
print. Because a TD3 MRZ encodes the same facts that appear in the visual
zone (name, number, dates, sex, nationality), the two zones can be compared
field by field. A disagreement between zones — or a failed check digit — is
exactly the class of error a pure-OCR pipeline silently stores.
"""

from __future__ import annotations

from dataclasses import dataclass

from .checksum import TD3_LINE_LENGTH


@dataclass(frozen=True)
class MRZFields:
    doc_type: str
    issuing_country: str
    surname: str
    given_names: str
    document_number: str
    nationality: str
    birth_date: str   # YYMMDD as read
    sex: str
    expiry_date: str  # YYMMDD as read
    personal_number: str


@dataclass(frozen=True)
class FieldCheck:
    field: str
    mrz_value: str
    visual_value: str
    match: bool


def parse_td3(line1: str, line2: str) -> MRZFields:
    """Parse the two TD3 lines back into structured fields."""
    if len(line1) != TD3_LINE_LENGTH or len(line2) != TD3_LINE_LENGTH:
        raise ValueError("TD3 lines must be exactly 44 characters")
    name_field = line1[5:44]
    surname, _, given = name_field.partition("<<")
    return MRZFields(
        doc_type=line1[0],
        issuing_country=line1[2:5],
        surname=surname.replace("<", " ").strip(),
        given_names=given.replace("<", " ").strip(),
        document_number=line2[0:9].rstrip("<"),
        nationality=line2[10:13],
        birth_date=line2[13:19],
        sex=line2[20],
        expiry_date=line2[21:27],
        personal_number=line2[28:42].rstrip("<"),
    )


def _date_to_yymmdd(iso_date: str) -> str:
    """'1991-03-14' -> '910314'."""
    y, m, d = iso_date.split("-")
    return y[-2:] + m + d


def cross_check(mrz: MRZFields, visual: dict[str, str]) -> list[FieldCheck]:
    """Compare MRZ-decoded fields against visual-zone OCR values.

    ``visual`` maps field name -> normalized visual value, e.g.
    ``{"surname": "CARTER", "date_of_birth": "1991-03-14", ...}``.
    """
    pairs: list[tuple[str, str, str]] = []
    if "surname" in visual:
        pairs.append(("surname", mrz.surname, visual["surname"].upper()))
    if "given_names" in visual:
        pairs.append(("given_names", mrz.given_names, visual["given_names"].upper()))
    if "document_number" in visual:
        pairs.append(("document_number", mrz.document_number, visual["document_number"].upper()))
    if "sex" in visual:
        pairs.append(("sex", mrz.sex, visual["sex"].upper()))
    if "date_of_birth" in visual:
        pairs.append(("date_of_birth", mrz.birth_date, _date_to_yymmdd(visual["date_of_birth"])))
    if "expiry_date" in visual:
        pairs.append(("expiry_date", mrz.expiry_date, _date_to_yymmdd(visual["expiry_date"])))

    return [
        FieldCheck(field=name, mrz_value=a, visual_value=b, match=a == b)
        for name, a, b in pairs
    ]
