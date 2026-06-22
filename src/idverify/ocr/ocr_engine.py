"""OCR engine seam.

Every OCR backend implements :class:`OCREngine`. The default in tests, the
demo and the docker-compose stack is :class:`~idverify.ocr.mock_paddle.MockPaddleEngine`,
which replays deterministic fixture output. The GPU engine in
``paddle_gpu.py`` is import-guarded — installing CUDA is never required to
run this repo.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field


@dataclass(frozen=True)
class OCRField:
    """One detected visual-zone field."""

    name: str
    value: str
    confidence: float
    bbox: tuple[int, int, int, int]  # x, y, w, h on the source image
    glare: bool = False


@dataclass
class OCRResult:
    doc_id: str
    image: str
    document_type: str
    fields: list[OCRField]
    mrz_lines: tuple[str, str]            # MRZ as *read* from the image
    timings_ms: dict[str, int] = field(default_factory=dict)
    engine: str = "unknown"
    notes: str = ""


class OCREngine(ABC):
    """Interface every OCR backend implements."""

    name: str = "ocr"

    @abstractmethod
    def extract(self, doc_ref: str) -> OCRResult:
        """Run OCR for a document reference (fixture id or uploaded file)."""
        raise NotImplementedError
