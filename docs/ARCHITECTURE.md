# ID-Verify — Architecture

> System design for the ID-Verify identity-document extraction pipeline and its
> forensic extraction console. This document reflects the **actual code** in the
> repository. It is a portfolio *demo*: it runs fully offline on synthetic ICAO
> 9303 specimen data, with no API keys and no GPU. Real OCR (PaddleOCR/CUDA) and
> the provider Vision fallback exist behind documented seams and are off by
> default. Provider-neutral wording is used for the vision/model layer.

---

## 1. Component diagram

```
                         ┌───────────────────────────────────────────────────┐
                         │            idverify  (Python core)                  │
                         │                                                     │
  POST /v1/extract       │   ┌──────────────────────────────────────────┐     │
  (FastAPI, mock-backed) │   │              Pipeline.extract()           │     │
        │                │   │                                            │     │
        ▼                │   │  1. OCR (seam)        ── OCREngine ─────┐  │     │
  ┌─────────────┐        │   │     default: MockPaddleEngine           │  │     │
  │ api/main.py │───────▶│   │     prod:    PaddleOCR / CUDA   (guard) │  │     │
  │ schemas.py  │        │   │                                         ▼  │     │
  └─────────────┘        │   │  2. per-field fallback (seam)  ── VisionFallback │
                         │   │     trigger: confidence < 0.85          │  │     │
                         │   │     default: MockVisionFallback         │  │     │
                         │   │     prod:    Claude Vision      (guard) │  │     │
                         │   │                                         │  │     │
                         │   │  3. MRZ check digits (recompute, 7-3-1) ◀┘  │     │
                         │   │       mrz/checksum.py  validate_td3()      │     │
                         │   │  4. MRZ ↔ visual cross-check               │     │
                         │   │       mrz/cross_check.py                   │     │
                         │   │  5. merge + score + engine attribution     │     │
                         │   │  +  PII mask + 72h audit  (pii.py)         │     │
                         │   └──────────────────────────────────────────┘     │
                         │              │  ExtractionResult                    │
                         └──────────────┼───────────────────────────────────--─┘
                                        │
              scripts/demo.py  (make demo)  ── asserts headline numbers,
                                        │      exits non-zero on drift
                                        ▼
                              web/run.json   (committed run, 2 documents)
                                        │
                          Vite  @run alias  (vite.config.ts)
                                        ▼
                  ┌──────────────────────────────────────────────┐
                  │   apps/web  (React 18 + Vite + TypeScript)     │
                  │                                                │
                  │   run.ts  ── typed view + in-browser 7-3-1     │
                  │              check-digit recompute             │
                  │     │                                          │
                  │     ├─ PassportPanel   fields + bounding boxes │
                  │     ├─ MrzPanel        recomputed CD table +   │
                  │     │                  cross-check rows        │
                  │     ├─ FieldTable      value/conf/engine       │
                  │     ├─ ReviewPanel     CLEARED / FLAGGED gate   │
                  │     └─ StagePanel      JSON + timing waterfall  │
                  │   App.tsx  specimen toggle (2 committed docs)   │
                  └──────────────────────────────────────────────┘
                       static SPA → web-dist/  (offline, no keys)
```

The hero path — `mrz/generator.py` → `mrz/checksum.py` → `mrz/cross_check.py` —
is pure Python, unit-tested, and runs identically in mock and production modes.

---

## 2. Python pipeline stages

`Pipeline.extract(doc_ref)` (`src/idverify/pipeline.py`) runs five ordered
stages and returns an `ExtractionResult`. Stage order is load-bearing.

1. **Primary OCR** — `self.ocr.extract(doc_ref)` returns the visual-zone fields
   (each `value`, `confidence`, `bbox`, `glare`) and the two raw MRZ lines. The
   default engine is `MockPaddleEngine`, which:
   - replays the fixture's `visual_zone` field boxes/confidences, and
   - **generates** the MRZ from the fixture's `document` facts via
     `generate_td3`, so check digits are correct **by construction**, then
   - optionally applies `mrz_corruption` entries that flip single characters —
     simulating a real OCR misread (the glare fixture flips `7`→`1` at line 2,
     position 24). This is what the downstream stages must catch.

2. **Per-field Vision fallback** — any visual field with
   `confidence < FALLBACK_THRESHOLD (0.85)` is re-read from its crop by
   `self.vision.read_field(...)`; only that field's `value`/`confidence`/`engine`
   /`note` are replaced, and the field name is appended to `fallback_invoked_for`.
   The default fallback is `MockVisionFallback` (deterministic replay of the
   fixture's `vision_fallback` answer). One targeted re-read rescues the field
   instead of failing the document.

3. **MRZ check digits (recomputed, never trusted)** — `validate_td3(line1,
   line2)` recomputes all five TD3 line-2 check digits from the characters as
   read and compares each to the digit present in the MRZ. Any mismatch becomes
   a warning ("computed X, document shows Y — single-character OCR error
   suspected") and forces `mrz_checksum_valid = false`.

4. **MRZ ↔ visual-zone cross-check** — if line lengths are valid, `parse_td3`
   decodes the MRZ back into fields and `cross_check` compares name, document
   number, sex, birth date, and expiry against the visual values. For each pair:
   - **match + passing check digit + still on the primary engine** → upgrade
     attribution to `mrz+visual` and mark `cross_checked`;
   - **match only** → mark `cross_checked`;
   - **mismatch** → add a warning, keep the visual value, flag the document
     ("visual value kept, document flagged for review").

5. **Merge + scoring** — overall confidence is the mean of the per-field
   confidences (rounded to 2 dp); fields below `LOW_CONFIDENCE_FLOOR (0.90)` are
   listed in `low_confidence_fields`. A PII audit record
   (`build_audit_record`) with a 72h purge deadline is attached.

**PII** (`pii.py`) is cross-cutting: `mask_value` / `mask_date` produce
log-safe renderings (`masked_fields()`), `PIIMaskingFilter` scrubs registered
raw values from log records, and the audit record carries
`retention_policy = purge_72h`. The FastAPI handler registers each value with
the filter before logging.

---

## 3. The `make demo → web/run.json → @run → React` flow

The console never talks to the pipeline at runtime. It renders a **committed
snapshot** of a real run.

1. **`make demo`** runs `scripts/demo.py`. It:
   - generates and validates the specimen MRZ (5/5 by construction);
   - runs the pipeline on **both** committed fixtures, prints the forensic
     output, and **asserts the headline numbers** (clean: `confidence_overall ==
     0.97`, GPU-reference total `== 2412ms`, expiry rescued by fallback,
     checksum valid; glare: checksum invalid, cross-check mismatch present,
     a field rescued by the Vision fallback). It exits non-zero if any assertion
     breaks, so CI can smoke-test it.
   - `write_run_json()` serializes **both** runs (`_document_doc`) into
     `web/run.json` — the single source of truth for the console. Every value
     there is produced by the real pipeline; nothing is hand-authored.

2. **Vite `@run` alias** — `vite.config.ts` aliases `@run` to
   `web/run.json`. `apps/web/src/run.ts` does `import runData from '@run'` and
   exposes it as a typed `Run`. A `predev`/`prebuild` guard
   (`scripts/ensure-run.mjs`) regenerates `run.json` if missing.

3. **React render** — `App.tsx` reads `run.documents` and renders the selected
   document through the panels. The Vite root is `apps/web`; `npm run build`
   runs `tsc --noEmit && vite build` and emits the static SPA to `web-dist/`.
   The same `web/run.json`-backed static console is also mounted by FastAPI at
   `/console`.

---

## 4. Client-side MRZ check-digit recompute (ICAO 9303 7-3-1)

The console does not trust the check-digit results stored in `run.json` — it
**recomputes them in the browser** from the MRZ as read, using the same
algorithm shipped in `idverify.mrz.checksum`.

- `run.ts` ports the arithmetic verbatim: `charValue` (`'<'`→0, digits→0-9,
  `'A'`-`'Z'`→10-35), and `checkDigit(data)` = `Σ charValue(cᵢ)·WEIGHTS[i%3] mod
  10` with `WEIGHTS = [7, 3, 1]`.
- `recomputeChecks(line2)` slices the five TD3 fields out of line 2
  (document number `0:9` → CD at 9; DOB `13:19` → 19; expiry `21:27` → 27;
  personal number `28:42` → 42; composite `0:10 + 13:20 + 21:43` → 43),
  recomputes each `expected`, reads the `found` digit, and returns
  `ok = expected === found`.
- `MrzPanel.tsx` calls `recomputeChecks` and renders the CD table and the MRZ
  line with each computed-vs-read pair; a failing CD renders red (`cd-bad` /
  `row-bad`). The header reads "5/5 check digits recomputed" or "check digit
  failure detected" purely from those recomputed results.

For the glare specimen, the injected `7`→`1` at the expiry digit makes both the
**expiry** and the **composite** check digits fail — recomputed independently in
Python and again in the browser.

---

## 5. Specimen toggle & verdict gating

- **Toggle.** `App.tsx` holds `idx` over `run.documents` (two committed docs:
  `specimen_julia_carter`, `specimen_glare_carter`). The header renders a button
  per document — labeled "Clean specimen" or "Handled failure" with a `FLAG`
  badge — and a review-queue count of documents where `!mrz.checksum_valid`. A
  `?doc=` query param can preselect; `?fault=1` is a diagnostic that forces the
  error boundary (it does not touch the pipeline or check-digit logic).
- **Verdict gate.** `ReviewPanel.tsx` computes `flagged = !checksum_valid ||
  warnings.length > 0`:
  - **CLEARED** — "every check digit valid, every zone agrees" (clean specimen,
    auto-cleared, expiry rescued per-field).
  - **FLAGGED** — "checksum + cross-check disagreement caught before storage"
    (glare specimen), with the pipeline warnings listed verbatim and the PII /
    retention line shown.

This mirrors the Python verdict: a document is clean only when the recomputed
check digits all pass *and* the cross-check raised no warnings.

---

## 6. Data flow (summary)

```
fixture JSON (document facts + visual_zone + optional mrz_corruption + timings)
   │  MockPaddleEngine: replay visual zone + generate MRZ (+inject corruption)
   ▼
OCRResult ─▶ Pipeline ─▶ ExtractionResult (fields w/ engine attribution,
   │                       mrz_checks, cross_checks, confidence, warnings,
   │                       timings, masked_fields, pii_audit)
   │  scripts/demo.py: assert headline numbers, serialize
   ▼
web/run.json ─▶ (Vite @run) ─▶ run.ts (typed + in-browser CD recompute)
   ▼
React panels (fields/bbox, recomputed CD table, cross-check, verdict, waterfall)
```

The API path (`POST /v1/extract`) runs the *same* `Pipeline`; in `MOCK_MODE`
(default) the uploaded filename maps onto a fixture, and `to_response` shapes the
`ExtractionResponse`.

---

## 7. Tech stack

| Layer | Technology | Notes |
|---|---|---|
| Pipeline core | **Python 3** (stdlib + dataclasses) | OCR/Vision behind ABC seams; runs key-free, GPU-free |
| MRZ | ICAO 9303 **TD3** generator + validator + cross-check | pure Python, unit-tested; 7-3-1 weighted mod-10 |
| API | **FastAPI** + **Pydantic** | `POST /v1/extract`, `/v1/health`, `/v1/documents`; mock-backed by default |
| Primary OCR | `MockPaddleEngine` (default) · **PaddleOCR / CUDA** (prod, import-guarded) | selected via `OCR_ENGINE`; production needs NVIDIA runtime |
| Vision fallback | `MockVisionFallback` (default) · provider **Vision model** (prod, import-guarded) | needs the vision extra + API key; provider-neutral in product docs |
| PII | stdlib `logging.Filter` + audit dataclass | masking + `purge_72h` retention |
| Demo / CI gate | `scripts/demo.py` (`make demo`) | asserts numbers, writes `web/run.json` |
| Console | **React 18** + **Vite 5** + **TypeScript 5** | static SPA; `@run` alias; in-browser CD recompute |
| Packaging | **Docker** (NVIDIA runtime), `docker-compose` | CPU/mock by default |
| Tests | **pytest** | MRZ check-digit gate + pipeline + API + PII |

---

## 8. Key design decisions & trade-offs

- **Seam-first, mock-by-default OCR & Vision.** The OCR and Vision layers are
  ABCs with deterministic mock defaults.
  - *Why:* the verification hero path (checksum + cross-check) is the valuable,
    failure-prone logic; putting models behind seams makes it testable and
    reproducible without GPU/keys.
  - *Trade-off:* the demo does not exercise real OCR/inference; accuracy on real
    documents is not measured here. Real engines are import-guarded and raise a
    clear error if selected without their dependency.

- **MRZ generated by construction, corruption injected.** The mock emits a valid
  MRZ from document facts, then optionally flips single characters.
  - *Why:* guarantees the check digits are never hand-typed, and lets the repo
    inject a *known* misread the verification stage must catch — a real test of
    the logic, not a staged success.
  - *Trade-off:* the corruption set is curated (one fixture, one flip), so this
    demonstrates the mechanism rather than measuring recall.

- **Check digits recomputed, never trusted — twice.** Recomputed in Python and
  again in the browser from the MRZ as read.
  - *Why:* a stored "valid" flag could be wrong or stale; recomputing client-side
    lets a reviewer independently confirm every `CD ✓`.
  - *Trade-off:* the 7-3-1 arithmetic is duplicated in `checksum.py` and
    `run.ts` and must be kept in sync (the port is documented as verbatim).

- **Per-field rescue + field-level attribution instead of whole-document
  pass/fail.** Only sub-threshold fields are re-read; each field records which
  engine produced it.
  - *Why:* one degraded field shouldn't fail an onboarding; reviewers need to
    know provenance.
  - *Trade-off:* more bookkeeping in the merge step and a richer response shape.

- **Console renders a committed run, not a live call.** `make demo` → static
  `web/run.json`.
  - *Why:* the console is fully offline, deterministic, and demo-able anywhere;
    CI asserts the numbers so they can't drift silently.
  - *Trade-off:* it shows two fixed specimens, not arbitrary uploads — explicitly
    out of scope for the demo.

- **GPU timings labeled, not faked.** Fixtures carry `gpu_reference_timings_ms`
  and every surface labels them "timings from GPU reference run; demo runs CPU
  mock".
  - *Why:* the offline mock runs in microseconds; presenting reference latency
    without that label would be misleading.
  - *Trade-off:* the headline 2.4s is a reference figure, not a measurement of
    this offline run.

- **PII rules designed in, not bolted on.** Masking filter + constant retention.
  - *Why:* identity data is PII end to end; making retention a constant avoids a
    forgettable config.
  - *Trade-off:* no real storage/purge job exists in the demo — the audit record
    expresses the policy, not its enforcement.

- **TD3-only MRZ.** Only passport-size two-line MRZs are parsed/validated.
  - *Why:* keeps the verification logic focused and fully testable.
  - *Trade-off:* TD1/TD2 (ID-card/visa formats) are out of scope.
