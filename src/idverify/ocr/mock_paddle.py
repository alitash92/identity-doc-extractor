"""MockPaddleEngine — the DEFAULT OCR backend.

Replays deterministic field boxes and confidences from a committed fixture.
Two honesty rules are enforced here:

1. The MRZ the "camera" reads is *generated* by ``idverify.mrz.generator``
   from the fixture's document facts, so its check digits are correct by
   construction — never hand-typed.
2. Fixtures may declare ``mrz_corruption`` entries that flip single
   characters, simulating a real OCR misread (e.g. glare turning '7' into
   '1'). The downstream checksum + cross-check stage is expected to catch
   exactly these.

Timings in fixtures are labeled ``gpu_reference_timings_ms`` — they document
the production GPU run; this mock executes in microseconds on CPU.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..mrz.generator import TD3Document, generate_td3
from .ocr_engine import OCREngine, OCRField, OCRResult

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "fixtures"


class MockPaddleEngine(OCREngine):
    name = "mock-paddle"

    def __init__(self, fixtures_dir: Path | None = None) -> None:
        self.fixtures_dir = fixtures_dir or FIXTURES_DIR

    def available_documents(self) -> list[str]:
        return sorted(p.stem for p in self.fixtures_dir.glob("specimen_*.json"))

    def extract(self, doc_ref: str) -> OCRResult:
        path = self.fixtures_dir / f"{doc_ref}.json"
        if not path.exists():
            raise FileNotFoundError(
                f"no fixture for {doc_ref!r}; available: {self.available_documents()}"
            )
        data = json.loads(path.read_text())

        fields = [
            OCRField(
                name=name,
                value=spec["value"],
                confidence=spec["confidence"],
                bbox=tuple(spec["bbox"]),
                glare=spec.get("glare", False),
            )
            for name, spec in data["visual_zone"].items()
        ]

        # MRZ is emitted by the generator — correct by construction.
        mrz = generate_td3(TD3Document(**data["document"]))
        line1, line2 = mrz.line1, mrz.line2

        # Then optionally corrupted, simulating what the OCR actually read.
        for c in data.get("mrz_corruption", []):
            line = line1 if c["line"] == 1 else line2
            pos = c["pos"]
            line = line[:pos] + c["char"] + line[pos + 1 :]
            if c["line"] == 1:
                line1 = line
            else:
                line2 = line

        return OCRResult(
            doc_id=data["doc_id"],
            image=data["image"],
            document_type=data["document_type"],
            fields=fields,
            mrz_lines=(line1, line2),
            timings_ms=data.get("gpu_reference_timings_ms", {}),
            engine=self.name,
            notes=data.get("notes", ""),
        )
