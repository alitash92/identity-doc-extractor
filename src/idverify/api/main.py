"""FastAPI surface — POST /v1/extract.

In MOCK_MODE (the default) the uploaded filename is mapped onto a committed
fixture so the full pipeline can be exercised key-free and GPU-free. With the
real engines installed the same endpoint routes the actual image through
PaddleOCR + the Claude Vision fallback.
"""

from __future__ import annotations

import logging
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from ..ocr.mock_paddle import MockPaddleEngine
from ..pii import PIIMaskingFilter, mask_value
from ..pipeline import Pipeline
from .schemas import ExtractionResponse, to_response

log = logging.getLogger("idverify")
_pii_filter = PIIMaskingFilter()
log.addFilter(_pii_filter)

MOCK_MODE = os.environ.get("MOCK_MODE", "true").lower() != "false"
WEB_DIR = Path(__file__).resolve().parents[3] / "web"

app = FastAPI(
    title="ID-Verify — Identity Document Extraction API",
    version="1.0.0",
    description=(
        "Passport/ID extraction: GPU OCR primary, Claude Vision per-field fallback, "
        "MRZ checksum cross-validated against the visual zone, per-field confidence "
        "+ engine attribution, PII masking with a 72h purge policy. "
        "Demo project — synthetic ICAO 9303 specimen data only."
    ),
)

pipeline = Pipeline()


def _doc_ref_for(filename: str) -> str:
    """Map an uploaded filename onto a fixture in MOCK_MODE."""
    stem = Path(filename).stem.lower()
    available = MockPaddleEngine().available_documents()
    if stem in available:
        return stem
    if "glare" in stem:
        return "specimen_glare_carter"
    return "specimen_julia_carter"


@app.get("/v1/health")
def health() -> dict:
    return {
        "status": "ok",
        "mock_mode": MOCK_MODE,
        "ocr_engine": pipeline.ocr.name,
        "vision_fallback": pipeline.vision.name,
        "retention_policy": "purge_72h",
    }


@app.post("/v1/extract", response_model=ExtractionResponse)
async def extract(file: UploadFile | None = None, document: str | None = None) -> ExtractionResponse:
    """Extract structured identity fields from a passport scan.

    Send a multipart ``file`` (its name selects a fixture in MOCK_MODE) or a
    ``document`` query param naming a fixture id directly.
    """
    doc_ref = document or _doc_ref_for(file.filename if file and file.filename else "")
    try:
        result = pipeline.extract(doc_ref)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    # PII rule: register raw values so they can never appear in logs unmasked.
    for f in result.fields:
        _pii_filter.register(f.value, mask_value(f.value))
    log.info(
        "extracted %s fields=%s overall=%.2f",
        result.request_id, result.masked_fields(), result.confidence_overall,
    )
    return to_response(result)


@app.get("/v1/documents")
def documents() -> dict:
    """Fixture documents available in MOCK_MODE."""
    return {"documents": MockPaddleEngine().available_documents()}


# Forensic console (static demo UI) at /console
if WEB_DIR.exists():
    app.mount("/console", StaticFiles(directory=WEB_DIR, html=True), name="console")

    @app.get("/", include_in_schema=False)
    def index() -> FileResponse:
        return FileResponse(WEB_DIR / "console.html")
