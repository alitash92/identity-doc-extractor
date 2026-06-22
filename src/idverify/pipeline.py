"""Extraction pipeline: OCR -> per-field Vision fallback -> MRZ checksum ->
visual cross-check -> merge with engine attribution.

Stage order matters:

1. primary OCR (mock by default) reads the visual zone + MRZ;
2. any visual field below ``FALLBACK_THRESHOLD`` is re-read per-field by the
   Vision fallback — one cheap targeted call instead of failing the doc;
3. every MRZ check digit is recomputed (ICAO 9303 7-3-1) and compared to the
   digits as read;
4. MRZ fields are cross-checked against the visual zone — a disagreement in
   either direction is flagged, never silently stored;
5. the merge step records, per field, the value, the confidence, and which
   engine produced it.
"""

from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field

from .fallback.vision import MockVisionFallback, VisionFallback
from .mrz.checksum import validate_td3
from .mrz.cross_check import cross_check, parse_td3
from .ocr.mock_paddle import MockPaddleEngine
from .ocr.ocr_engine import OCREngine
from .pii import build_audit_record, mask_date, mask_value

FALLBACK_THRESHOLD = 0.85   # below this, re-read the field with Vision
LOW_CONFIDENCE_FLOOR = 0.90  # below this, the field is reported for review


@dataclass
class MergedField:
    name: str
    value: str
    confidence: float
    engine: str
    bbox: tuple[int, int, int, int]
    cross_checked: bool = False
    note: str = ""


@dataclass
class ExtractionResult:
    request_id: str
    doc_id: str
    image: str
    document_type: str
    fields: list[MergedField]
    mrz_lines: tuple[str, str]
    mrz_checksum_valid: bool
    mrz_checks: list[dict]
    cross_checks: list[dict]
    confidence_overall: float
    low_confidence_fields: list[str]
    engines: dict
    warnings: list[str]
    timings_ms: dict[str, int]
    timing_note: str
    pii_audit: dict

    def to_dict(self) -> dict:
        return asdict(self)

    def masked_fields(self) -> dict[str, str]:
        """PII-safe rendering of extracted values, for logs."""
        out = {}
        for f in self.fields:
            if f.name in ("date_of_birth", "expiry_date"):
                out[f.name] = mask_date(f.value)
            elif f.name in ("sex", "nationality"):
                out[f.name] = f.value
            else:
                out[f.name] = mask_value(f.value)
        return out


@dataclass
class Pipeline:
    ocr: OCREngine = field(default_factory=MockPaddleEngine)
    vision: VisionFallback = field(default_factory=MockVisionFallback)

    def extract(self, doc_ref: str) -> ExtractionResult:
        request_id = f"req_{uuid.uuid4().hex[:12]}"
        warnings: list[str] = []

        # ---- stage 1: primary OCR --------------------------------------
        ocr = self.ocr.extract(doc_ref)
        primary_label = "paddleocr-gpu" if ocr.engine == "paddle-gpu" else ocr.engine

        # ---- stage 2: per-field Vision fallback ------------------------
        merged: dict[str, MergedField] = {}
        fallback_used: list[str] = []
        for f in ocr.fields:
            mf = MergedField(
                name=f.name, value=f.value, confidence=f.confidence,
                engine=primary_label, bbox=f.bbox,
                note="glare detected" if f.glare else "",
            )
            if f.confidence < FALLBACK_THRESHOLD:
                answer = self.vision.read_field(doc_ref, f.name)
                mf.value = answer.value
                mf.confidence = answer.confidence
                mf.engine = answer.engine
                mf.note = answer.note or mf.note
                fallback_used.append(f.name)
            merged[mf.name] = mf

        # ---- stage 3: MRZ check digits (recomputed, never trusted) -----
        line1, line2 = ocr.mrz_lines
        report = validate_td3(line1, line2)
        for c in report.checks:
            if not c.ok:
                warnings.append(
                    f"MRZ {c.name} check digit mismatch: computed {c.expected}, "
                    f"document shows {c.found} — single-character OCR error suspected"
                )
        warnings.extend(report.errors)

        # ---- stage 4: MRZ <-> visual zone cross-check -------------------
        visual_values = {name: mf.value for name, mf in merged.items()}
        checks = []
        if report.line_lengths_ok:
            mrz_fields = parse_td3(line1, line2)
            checks = cross_check(mrz_fields, visual_values)
            failed_cd_names = {c.name for c in report.checks if not c.ok}
            for chk in checks:
                mf = merged.get(chk.field)
                if mf is None:
                    continue
                if chk.match and chk.field not in failed_cd_names and mf.engine == primary_label:
                    # confirmed by two independent zones + a valid check digit
                    mf.engine = "mrz+visual"
                    mf.cross_checked = True
                elif chk.match:
                    mf.cross_checked = True
                else:
                    warnings.append(
                        f"cross-check mismatch on {chk.field}: MRZ reads "
                        f"{chk.mrz_value!r}, visual zone reads {chk.visual_value!r} "
                        f"— visual value kept, document flagged for review"
                    )

        # ---- stage 5: merge + scoring -----------------------------------
        fields = list(merged.values())
        confidence_overall = round(sum(f.confidence for f in fields) / len(fields), 2)
        low_confidence = [f.name for f in fields if f.confidence < LOW_CONFIDENCE_FLOOR]

        audit = build_audit_record(request_id)
        return ExtractionResult(
            request_id=request_id,
            doc_id=ocr.doc_id,
            image=ocr.image,
            document_type=ocr.document_type,
            fields=fields,
            mrz_lines=(line1, line2),
            mrz_checksum_valid=report.valid,
            mrz_checks=[asdict(c) for c in report.checks],
            cross_checks=[asdict(c) for c in checks],
            confidence_overall=confidence_overall,
            low_confidence_fields=low_confidence,
            engines={
                "primary": primary_label,
                "fallback": self.vision.name,
                "fallback_invoked_for": fallback_used,
                "merge_strategy": "field_level_vote",
            },
            warnings=warnings,
            timings_ms=dict(ocr.timings_ms),
            timing_note="timings from GPU reference run; demo runs CPU mock",
            pii_audit=asdict(audit),
        )
