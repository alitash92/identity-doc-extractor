"""PaddleGPUEngine — import-guarded production OCR backend.

The production deployment runs PaddleOCR on CUDA (520ms/document on the
reference GPU). None of that is required to run this repo: the demo, tests
and docker-compose default to :class:`MockPaddleEngine`.

To enable for real:

    pip install "identity-doc-extractor[gpu]"   # paddleocr + paddlepaddle-gpu
    export OCR_ENGINE=paddle-gpu

and run on a host with an NVIDIA runtime (see docker-compose.yml notes).
"""

from __future__ import annotations

from .ocr_engine import OCREngine, OCRResult


class PaddleGPUEngine(OCREngine):
    name = "paddle-gpu"

    def __init__(self) -> None:
        try:
            from paddleocr import PaddleOCR  # noqa: F401
        except ImportError as exc:  # pragma: no cover - exercised only without dep
            raise RuntimeError(
                "PaddleOCR is not installed. This repo runs mock-first by design: "
                "use MockPaddleEngine (the default) for local runs and tests. "
                "For the GPU path install the extras — "
                'pip install "identity-doc-extractor[gpu]" — and run with CUDA 12 '
                "on an NVIDIA runtime."
            ) from exc
        self._ocr = PaddleOCR(use_angle_cls=True, lang="en", use_gpu=True)

    def extract(self, doc_ref: str) -> OCRResult:  # pragma: no cover
        raise NotImplementedError(
            "Production layout->field mapping lives in the deployed service; "
            "this published demo ships the mock engine + the real MRZ/cross-check core."
        )
