"""Pydantic response schema — IdentityDocumentV2."""

from __future__ import annotations

from pydantic import BaseModel, Field

from ..pipeline import ExtractionResult


class FieldOut(BaseModel):
    name: str
    value: str
    confidence: float = Field(ge=0.0, le=1.0)
    engine: str
    bbox: tuple[int, int, int, int]
    cross_checked: bool
    note: str = ""


class MRZCheckOut(BaseModel):
    name: str
    expected: int
    found: int
    ok: bool


class CrossCheckOut(BaseModel):
    field: str
    mrz_value: str
    visual_value: str
    match: bool


class MRZOut(BaseModel):
    format: str = "TD3"
    line1: str
    line2: str
    checksum_valid: bool
    checks: list[MRZCheckOut]
    cross_check: str


class EnginesOut(BaseModel):
    primary: str
    fallback: str
    fallback_invoked_for: list[str]
    merge_strategy: str


class PIIAuditOut(BaseModel):
    request_id: str
    masked_in_logs: bool
    retention_policy: str
    received_at: str
    purge_after: str


class ExtractionResponse(BaseModel):
    """IdentityDocumentV2"""

    request_id: str
    document_type: str
    issuing_country: str
    fields: list[FieldOut]
    mrz: MRZOut
    confidence_overall: float
    low_confidence_fields: list[str]
    engines: EnginesOut
    warnings: list[str]
    timings_ms: dict[str, int]
    timing_note: str
    pii_audit: PIIAuditOut


def to_response(result: ExtractionResult) -> ExtractionResponse:
    by_name = {f.name: f for f in result.fields}
    cross_state = (
        "visual_zone_match"
        if result.cross_checks and all(c["match"] for c in result.cross_checks)
        else "mismatch_flagged"
    )
    return ExtractionResponse(
        request_id=result.request_id,
        document_type=result.document_type,
        issuing_country=by_name["nationality"].value if "nationality" in by_name else "",
        fields=[
            FieldOut(
                name=f.name, value=f.value, confidence=f.confidence, engine=f.engine,
                bbox=f.bbox, cross_checked=f.cross_checked, note=f.note,
            )
            for f in result.fields
        ],
        mrz=MRZOut(
            line1=result.mrz_lines[0],
            line2=result.mrz_lines[1],
            checksum_valid=result.mrz_checksum_valid,
            checks=[MRZCheckOut(**{k: c[k] for k in ("name", "expected", "found", "ok")}) for c in result.mrz_checks],
            cross_check=cross_state,
        ),
        confidence_overall=result.confidence_overall,
        low_confidence_fields=result.low_confidence_fields,
        engines=EnginesOut(**result.engines),
        warnings=result.warnings,
        timings_ms=result.timings_ms,
        timing_note=result.timing_note,
        pii_audit=PIIAuditOut(**result.pii_audit),
    )
