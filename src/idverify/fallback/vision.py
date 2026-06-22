"""Per-field Claude Vision fallback.

When the primary OCR engine reports a field below the confidence floor
(glare, handwriting, worn laminate), the pipeline re-reads *only that field's
crop* with a vision model instead of failing the whole document.

Mock-first: :class:`MockVisionFallback` is the default and replays the
fixture's ``vision_fallback`` answers deterministically.
:class:`ClaudeVisionFallback` is the real implementation, import-guarded
behind the ``anthropic`` package and ``ANTHROPIC_API_KEY``.
"""

from __future__ import annotations

import json
import os
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "fixtures"


@dataclass(frozen=True)
class FallbackAnswer:
    field: str
    value: str
    confidence: float
    engine: str
    note: str = ""


class VisionFallback(ABC):
    name: str = "vision"

    @abstractmethod
    def read_field(self, doc_ref: str, field: str) -> FallbackAnswer:
        """Re-read a single low-confidence field from the document image."""
        raise NotImplementedError


class MockVisionFallback(VisionFallback):
    """DEFAULT — deterministic replay of recorded fallback answers."""

    name = "claude-vision(mock)"

    def __init__(self, fixtures_dir: Path | None = None) -> None:
        self.fixtures_dir = fixtures_dir or FIXTURES_DIR

    def read_field(self, doc_ref: str, field: str) -> FallbackAnswer:
        data = json.loads((self.fixtures_dir / f"{doc_ref}.json").read_text())
        answers = data.get("vision_fallback", {})
        if field not in answers:
            raise KeyError(f"fixture {doc_ref!r} has no recorded fallback for {field!r}")
        spec = answers[field]
        return FallbackAnswer(
            field=field,
            value=spec["value"],
            confidence=spec["confidence"],
            engine=self.name,
            note=spec.get("note", ""),
        )


class ClaudeVisionFallback(VisionFallback):
    """Real implementation — guarded; never required to run this repo."""

    name = "claude-vision"
    MODEL = "claude-opus-4-8"

    def __init__(self) -> None:
        if not os.environ.get("ANTHROPIC_API_KEY"):
            raise RuntimeError(
                "set ANTHROPIC_API_KEY to use the real Claude Vision fallback; "
                "the demo and tests run against MockVisionFallback (default)."
            )
        try:
            import anthropic
        except ImportError as exc:
            raise RuntimeError(
                'install the vision extra: pip install "identity-doc-extractor[vision]"'
            ) from exc
        self._client = anthropic.Anthropic()

    def read_field(self, doc_ref: str, field: str) -> FallbackAnswer:
        import base64

        image_path = Path(doc_ref)
        image_data = base64.standard_b64encode(image_path.read_bytes()).decode("utf-8")
        response = self._client.messages.create(
            model=self.MODEL,
            max_tokens=256,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": "image/jpeg",
                                "data": image_data,
                            },
                        },
                        {
                            "type": "text",
                            "text": (
                                f"Read the value of the '{field}' field on this identity "
                                "document crop. Reply with the value only, exactly as printed."
                            ),
                        },
                    ],
                }
            ],
        )
        value = next(b.text for b in response.content if b.type == "text").strip()
        return FallbackAnswer(field=field, value=value, confidence=0.90, engine=self.name)
