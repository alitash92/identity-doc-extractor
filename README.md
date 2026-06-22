# ID-Verify — Identity Document Extraction API

> **Demo project.** Anonymized rebuild of a production engagement for a travel-tech / KYC onboarding client.
> All data is synthetic — the passport is an **ICAO 9303 specimen** (UTO/Utopia convention, holder "Julia Mae Carter").
> The repo runs fully offline: no API keys, no GPU required.

![ID-Verify forensic extraction console](./screenshots/console.png)
*Extraction console: detected fields with bounding boxes and per-field confidence, validated JSON output, engine attribution, and the stage-by-stage GPU timing waterfall. MRZ check digits are recomputed live — every `CD ✓` is calculated, not asserted.*

## Outcome

**0.97 overall confidence** on the specimen set at **2.4s end-to-end** (GPU reference run: RTX A5000, CUDA 12, 520ms OCR stage). The MRZ checksum + visual-zone cross-check catches **single-character OCR errors that pure-OCR solutions silently store**. The review-queue impact is measurable in the demo itself: **12 of 14 extracted fields clear the 0.85 confidence gate first pass**, the two glare-hit expiry fields are **rescued per-field by the Vision fallback** instead of failing their documents, and only the document with the corrupted MRZ is flagged for human review — field-level rescue and targeted flagging instead of whole-document escalation, the same routing that drove the manual-review reduction on the original engagement (representative result; not re-measured in this repo). Every check digit in this repo is computed with the ICAO 9303 7-3-1 algorithm by a generator + validator pair under unit test; nothing is hand-typed.

| Metric | Value | Where it's computed |
|---|---|---|
| Overall confidence (clean specimen) | **0.97** | mean of 7 per-field scores, `pipeline.py` → asserted in `scripts/demo.py` |
| End-to-end latency (GPU reference) | **2.4s** (2,412ms) | sum of fixture stage timings → asserted in `scripts/demo.py` |
| TD3 check digits valid by construction | **5/5** | `mrz/generator.py` + `mrz/checksum.py` → `tests/test_mrz.py` |
| Injected single-char MRZ misread caught | **2 check digits + cross-check** | glare fixture → asserted in demo + tests |

## Challenge

Identity documents are hostile inputs: printed text, a machine-readable zone (MRZ), glare-prone laminate, and dozens of national formats — and the accuracy bar is unforgiving because a wrong digit is a wrong identity record. Two failure modes dominate:

1. **Glare and low-quality capture** tank OCR confidence on individual fields (typically the expiry date under laminate), and failing the whole document for one field wrecks onboarding conversion.
2. **Single-character OCR misreads** (`7` → `1`) pass through pure-OCR pipelines silently, because nothing downstream re-verifies what was read.

On top of that, every byte is PII: logs and storage had to be designed for masking and retention limits from day one.

## Approach

- **Single endpoint** — `POST /v1/extract` (FastAPI): send a passport photo or scan, get back validated, structured identity fields, each carrying its own confidence and the engine that produced it.
- **GPU OCR primary, Vision fallback per-field** — PaddleOCR (CUDA) reads the full document; any field below the 0.85 confidence threshold is re-read by Claude Vision from a field crop. One cheap targeted call rescues the document instead of failing it.
- **MRZ trusted nothing** — the TD3 check digits are *recomputed* (ICAO 9303 7-3-1 weights) against the digits as read, then every MRZ field is **cross-checked against the visual zone**. A disagreement in either direction is flagged for review, never silently stored. This is the layer that catches the single-character misreads.
- **Field-level merge with attribution** — each output field records `value + confidence + engine` (`paddleocr-gpu`, `claude-vision`, or `mrz+visual` when two independent zones and a valid check digit agree).
- **PII by design** — a logging filter masks every extracted value before it can reach a log line; each request gets an audit record with a **72-hour purge** timestamp.
- **Mock-first engineering** — PaddleOCR and Claude Vision sit behind interfaces with deterministic mock defaults, so the full pipeline (including the checksum/cross-check hero path) runs key-free and GPU-free in CI. That seam is deliberate, not a shortcut: it is what makes the verification logic testable.

![Vision fallback rescuing a glare-degraded scan](./screenshots/fallback-rescue.png)
*Handled failure: a glare-degraded scan corrupts one MRZ character. The recomputed expiry + composite check digits fail, the visual-zone cross-check confirms the misread, and Claude Vision rescues the expiry field from a crop — flagged for review instead of silently stored.*

## Context

ID-Verify is the extraction core of a KYC onboarding flow: travel-tech operators POST a photo or scan of a passport, ID card, or visa, and get back structured identity fields ready for verification workflows. Built over a 5-week engagement; this repo is the anonymized, fixture-driven rebuild of that pipeline with the production GPU/Claude integrations behind documented seams.

## My Role

**AI Engineer — OCR pipeline & API.** Designed and built the dual-engine extraction pipeline, the MRZ generator/validator/cross-check layer, the per-field fallback and merge strategy, the PII masking + retention design, and the FastAPI surface with Docker (NVIDIA runtime) deployment.

## Architecture

```mermaid
flowchart LR
    A[POST /v1/extract\npassport scan] --> B[Preprocess\n+ deskew]
    B --> C{OCREngine seam}
    C -->|default| C1[MockPaddleEngine\ndeterministic fixtures]
    C -->|production| C2[PaddleOCR\nCUDA · RTX A5000]
    C1 --> D[Visual-zone fields\n+ raw MRZ lines]
    C2 --> D
    D --> E{field conf\n< 0.85?}
    E -->|yes, per field| F{VisionFallback seam}
    F -->|default| F1[Mock vision\nfixture crops]
    F -->|production| F2[Claude Vision\nfield-crop re-read]
    E -->|no| G
    F1 --> G[MRZ checksum\nICAO 9303 · 7-3-1\nrecomputed]
    F2 --> G
    G --> H[MRZ ↔ visual zone\ncross-check]
    H --> I[Field-level merge\nvalue + conf + engine]
    I --> J[PII masking filter\n72h purge audit]
    J --> K[ExtractionResponse\nPydantic]
```

The hero path — `mrz/generator.py` → `mrz/checksum.py` → `mrz/cross_check.py` — is pure Python, fully unit-tested, and runs identically in mock and production modes.

## Quickstart

```bash
make demo     # end-to-end fixture run — stdlib only, nothing to install
make setup    # venv + dev extras (FastAPI, pytest)
make test     # 29 tests incl. the MRZ check-digit hard gate
```

### The extraction console (React + Vite + TypeScript)

The forensic console is a React 18 + Vite + TypeScript app under `apps/web`. It renders the committed pipeline run — extracted fields with per-field confidence + engine attribution, the recomputed TD3 check digits, the MRZ↔visual cross-check, and the flagged/handled-failure routing — entirely offline, no API keys and no GPU. `make demo` writes `web/run.json`; the app imports it via an `@run` Vite alias, and every number on screen is computed at runtime from that fixture run (the MRZ check digits are even recomputed in the browser with the same 7-3-1 algorithm shipped in `idverify.mrz.checksum`).

```bash
make demo     # writes web/run.json from the real pipeline (no keys, no GPU)
npm install   # one-time
npm run dev   # http://localhost:5174  (a predev guard regenerates run.json if missing)
npm run build # tsc --noEmit + vite build → web-dist/
```

Toggle the two committed documents from the header: the clean specimen (auto-cleared) and the handled-failure scan (flagged for review).

Optionally, the FastAPI surface:

```bash
make serve    # POST /v1/extract → http://127.0.0.1:8000  (OpenAPI docs at /docs)
docker compose up   # same API, containerized (CPU/mock by default)
```

### How these numbers are produced

`make demo` (`scripts/demo.py`) is the source of every headline number, and it **exits non-zero if any of them stops being true** — CI runs it as a smoke test:

1. Generates the specimen MRZ from document facts (`fixtures/specimen_julia_carter.json`) and validates all **5/5 TD3 check digits** — correct by construction, verified by recomputation.
2. Runs the clean scan: glare on the expiry field triggers the per-field Vision fallback; the mean of the 7 per-field confidences computes to **0.97**; the fixture's GPU stage timings sum to **2,412ms**.
3. Runs the glare fixture: a single injected MRZ character flip (`7`→`1` in the expiry) is caught by **two failing check digits** plus the **MRZ↔visual cross-check**, and the document is flagged — the handled-failure path, not a happy-path demo.

The React console renders this same `web/run.json` (footer: *"deterministic fixture run"*). Timing waterfall values are labeled **"timings from GPU reference run; demo runs CPU mock."**

### What runs locally vs what's mocked

| Component | Local demo / CI | Production |
|---|---|---|
| MRZ generator, checksum, cross-check | **Real** — pure Python, unit-tested | Same code |
| Pipeline, merge, PII masking, 72h audit | **Real** | Same code |
| FastAPI `POST /v1/extract` | **Real** (fixture-backed) | Same surface |
| PaddleOCR | `MockPaddleEngine` (default) | `pip install ".[gpu]"`, `OCR_ENGINE=paddle-gpu`, NVIDIA runtime |
| Claude Vision fallback | Mock branch (default) | `pip install ".[vision]"`, `ANTHROPIC_API_KEY` |
| React extraction console | **Real** — renders `web/run.json` offline | Same app, pointed at a live `/v1/extract` |

Real engines are import-guarded: selecting them without the dependency installed raises a clear *"install paddlepaddle-gpu / set ANTHROPIC_API_KEY"* error. `.env.example` shows where keys plug in; no key is ever required to go green.

## Skills & Deliverables

PaddleOCR · CUDA · Claude Vision · FastAPI · Pydantic · ICAO 9303 / MRZ · React · Vite · TypeScript · Docker (NVIDIA runtime) · PII Compliance · Python

---

MIT © Ali T. — demo project, synthetic ICAO 9303 specimen data only.
