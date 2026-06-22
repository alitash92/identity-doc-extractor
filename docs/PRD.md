# ID-Verify — Product Requirements Document (PRD)

> BMAD-style PRD for the ID-Verify identity-document extraction pipeline and its
> forensic extraction console.
>
> **Scope honesty note.** This is a portfolio *demo* project. It is an
> anonymized rebuild of a production KYC-onboarding engagement, driven entirely
> by **synthetic ICAO 9303 specimen data** (UTO / "Utopia" convention, fictional
> holder "Julia Mae Carter"). No real PHI / identity data is present, no real
> upload path is exposed in the console, and no API keys or GPU are required.
> Where this document says **Real** it means the code actually executes that
> logic in the offline demo/CI; where it says **Demo-only / Mock** it means the
> behavior is represented by committed fixtures or labeled reference values, not
> live capture. Claims are restricted to what the code and the two committed
> fixtures actually compute.

---

## 1. Goals & Background

### Goals

- Extract structured identity fields (surname, given names, document number,
  date of birth, sex, nationality, expiry date) from a passport-style document.
- Never silently store a wrong identity record. Every field that downstream can
  verify against a second source must be verified before it is trusted.
- Recover individual low-confidence fields (e.g. an expiry date under laminate
  glare) **per field** rather than failing the whole document, to protect
  onboarding conversion.
- Make the verification logic — MRZ check-digit recompute and MRZ ↔ visual-zone
  cross-check — fully testable and reproducible offline, without GPU or model
  API access.
- Surface the result in a forensic console where every number on screen is
  computed at runtime from a real pipeline run, not asserted in the UI.

### Background

Identity documents are hostile inputs: printed visual-zone text plus a
machine-readable zone (MRZ), glare-prone laminate, and many national formats.
Two failure modes dominate:

1. **Glare / low-quality capture** drops OCR confidence on individual fields
   (typically the expiry date under laminate). Failing the whole document for
   one field hurts onboarding conversion.
2. **Single-character OCR misreads** (e.g. `7` read as `1`) pass through
   pure-OCR pipelines silently, because nothing downstream re-verifies what was
   read.

A TD3 passport MRZ encodes the same facts that appear in the visual zone (name,
number, dates, sex, nationality) and carries ICAO 9303 check digits. That
redundancy is the lever this project uses: recompute the check digits and
cross-check the two zones, and the class of error that pure OCR stores silently
becomes detectable.

---

## 2. Problem Statement

A pure-OCR extraction pipeline produces a value and a confidence per field and
stores it. It cannot tell the difference between a confidently-read-but-wrong
character and a correct one, and it has no second opinion when a field is
degraded. The result is two unacceptable outcomes for a KYC flow: silently
stored wrong digits, and whole-document rejections caused by one bad field.

The product must instead:

- treat the MRZ as **untrusted input** and recompute its check digits from the
  characters as read (never read the check result back from a fixture or a
  model);
- **cross-check** MRZ-decoded fields against the visual zone and flag any
  disagreement for human review instead of storing it;
- **rescue** an individual low-confidence field with a targeted second read,
  keeping the rest of the document on the fast path.

---

## 3. Target Users

| User | Need |
|---|---|
| **KYC / onboarding operator (travel-tech)** | Submit a passport/ID scan and get structured fields ready for verification workflows, with clearly flagged exceptions rather than silent errors. |
| **Reviewer / ops analyst** | A short, specific review queue — only documents that genuinely need a human, with the exact disagreement spelled out (which field, MRZ value vs visual value, which check digit failed). |
| **Integrating engineer** | A single predictable endpoint (`POST /v1/extract`) returning a typed response with per-field confidence and engine attribution; able to run and test the verification logic without keys or GPU. |
| **Reviewer of this portfolio** | A self-contained, offline, honest demonstration: every headline number recomputed from a deterministic fixture run, with mock vs production seams documented. |

---

## 4. Functional Requirements

> IDs are referenced by the epics in §6.

- **FR1 — Single extraction endpoint.** `POST /v1/extract` accepts a multipart
  file (or a `document` query param naming a fixture in mock mode) and returns a
  typed `ExtractionResponse` (Pydantic). *(Real, fixture-backed in demo.)*
- **FR2 — Visual-zone OCR.** A primary OCR engine reads the visual-zone fields
  and the raw MRZ lines, each field carrying a value, a confidence, and a
  bounding box. *(Real interface; default backend is `MockPaddleEngine`
  replaying committed fixtures. Production backend is PaddleOCR/CUDA behind the
  same seam.)*
- **FR3 — Per-field fallback.** Any visual field whose confidence is below the
  fallback threshold (`FALLBACK_THRESHOLD = 0.85`) is re-read from its field
  crop by a Vision fallback, and only that field's value/confidence/engine is
  replaced. *(Real routing; default fallback is mock replay, production is a
  provider Vision model behind the seam.)*
- **FR4 — MRZ check-digit recompute.** Every TD3 line-2 check digit (document
  number, date of birth, expiry, personal number, composite) is recomputed with
  the ICAO 9303 7-3-1 weighted modulo-10 algorithm from the characters as read,
  and compared to the digit present in the MRZ. Any mismatch produces a warning
  and marks the document as not checksum-valid. *(Real — `mrz/checksum.py`, and
  recomputed again client-side in the browser, `apps/web/src/run.ts`.)*
- **FR5 — MRZ ↔ visual-zone cross-check.** MRZ-decoded fields (name, document
  number, sex, birth date, expiry date) are compared field-by-field against the
  visual-zone values. A disagreement is recorded as a warning and the visual
  value is kept and the document flagged; it is never silently overwritten.
  *(Real — `mrz/cross_check.py`.)*
- **FR6 — Engine attribution & field-level merge.** Each output field records
  `value + confidence + engine`. A field confirmed by a passing check digit and
  an agreeing visual zone is attributed `mrz+visual`; a rescued field is
  attributed to the Vision fallback; otherwise it carries the OCR engine label.
  *(Real — `pipeline.py`.)*
- **FR7 — Confidence scoring.** Overall confidence is the mean of the per-field
  confidences, rounded to two decimals. Fields below the low-confidence floor
  (`LOW_CONFIDENCE_FLOOR = 0.90`) are reported in `low_confidence_fields`.
  *(Real — `pipeline.py`.)*
- **FR8 — Review routing / verdict gate.** A document is **CLEARED** when every
  check digit is valid and there are no warnings; otherwise it is **FLAGGED**
  for human review. *(Real gate — `pipeline.py` produces the warnings/validity;
  the console renders `flagged = !checksum_valid || warnings.length > 0` in
  `ReviewPanel.tsx`.)*
- **FR9 — PII masking & retention.** Extracted values are masked before they can
  reach a log line; each request gets an audit record with a 72-hour purge
  deadline. *(Real — `pii.py`; masking filter applied in the API.)*
- **FR10 — Deterministic demo & smoke test.** `make demo` (`scripts/demo.py`)
  runs both fixtures end-to-end, prints the result, **exits non-zero if any
  asserted number changes**, and writes `web/run.json`. *(Real.)*
- **FR11 — Forensic console.** The React + Vite + TypeScript app imports
  `web/run.json` (via the `@run` alias) and renders fields + bounding boxes,
  the recomputed MRZ check-digit table, the cross-check rows, the verdict, the
  PII line, and the GPU-reference timing waterfall — entirely offline. The user
  can toggle between the two committed documents from the header. *(Real app;
  two committed specimens only — no live upload.)*

---

## 5. Non-Functional Requirements

- **NFR1 — Key-free / GPU-free by default.** The full pipeline including the
  verification hero path runs on the Python standard library plus this repo's
  core. Real engines (PaddleOCR/CUDA, provider Vision model) are import-guarded
  and never required; selecting one without its dependency raises a clear
  install/key error.
- **NFR2 — Determinism.** Given the committed fixtures, the pipeline produces
  the same field values, confidences, check-digit results, and verdicts on every
  run, so the demo can be asserted in CI.
- **NFR3 — Provider neutrality.** The vision/model layer is a seam
  (`VisionFallback` ABC) with a mock default; the production implementation is a
  thin adapter and is referenced provider-neutrally in product docs.
- **NFR4 — PII by design.** No extracted value reaches a log line unmasked;
  retention is a constant (`purge_72h`), not a forgettable config.
- **NFR5 — Verification is not trust-on-read.** Check digits are *computed*, not
  asserted or read back; the MRZ is generated from document facts by
  construction in the mock so corruption can be injected and must be caught.
- **NFR6 — Typed contracts.** The API response is a Pydantic model; the console
  consumes a typed view of the run (`run.ts` interfaces) — `npm run build` runs
  `tsc --noEmit` before `vite build`.
- **NFR7 — Synthetic-data-only.** All identity data is fictional ICAO 9303
  specimen data; no real PHI/identity data may be introduced.

---

## 6. Epics & User Stories

### Epic A — Extraction core (OCR + per-field fallback)

- **A1.** *As an integrating engineer*, I can `POST /v1/extract` a document and
  receive structured fields with per-field confidence and engine attribution.
  - **AC:** response is a typed `ExtractionResponse`; each field carries
    `value`, `confidence`, and `engine`.
  - **AC:** in mock mode an uploaded filename (or `document` param) maps to a
    committed fixture; an unknown fixture returns 404.
- **A2.** *As an operator*, a single glare-degraded field is rescued rather than
  failing the document.
  - **AC:** a visual field with confidence `< 0.85` triggers a per-field Vision
    re-read; only that field's value/confidence/engine changes.
  - **AC:** the rescued field is recorded in `engines.fallback_invoked_for`.
  - *Verified:* clean specimen — `expiry_date` (visual confidence `0.62`) is
    re-read and reported in `fallback_invoked_for`.

### Epic B — MRZ verification (recompute + cross-check)

- **B1.** *As a reviewer*, I never store a value that a recomputed check digit
  contradicts.
  - **AC:** all five TD3 line-2 check digits are recomputed with the ICAO 9303
    7-3-1 algorithm from the MRZ as read.
  - **AC:** any mismatch adds a warning and sets `checksum_valid = false`.
  - *Verified:* clean specimen → 5/5 pass; glare specimen → the injected `7`→`1`
    misread at line 2 fails the **expiry** and **composite** check digits.
- **B2.** *As a reviewer*, MRZ-decoded fields are confirmed against the visual
  zone.
  - **AC:** name, document number, sex, birth date, and expiry date are compared
    MRZ-vs-visual; a disagreement adds a warning and keeps the visual value
    (never silently overwrites).
  - **AC:** a field confirmed by an agreeing visual zone *and* a passing check
    digit is attributed `mrz+visual`.
  - *Verified:* glare specimen → cross-check mismatch on `expiry_date` (MRZ vs
    visual) is recorded as a warning.
- **B3.** *As a portfolio reviewer*, I can see the check digits recomputed in my
  own browser.
  - **AC:** the console recomputes every check digit client-side from the MRZ as
    read (`run.ts` → `MrzPanel.tsx`), independent of the fixture's stored result.
  - **AC:** a failing check digit renders red on the MRZ line and in the table.

### Epic C — Review routing & verdict gate

- **C1.** *As an operator*, each document lands on exactly one of two outcomes.
  - **AC:** **CLEARED** when `checksum_valid` and no warnings; **FLAGGED**
    otherwise.
  - **AC:** the console header shows a per-document badge ("Clean specimen" /
    "Handled failure" + `FLAG`) and a review-queue count of flagged documents.
  - *Verified:* clean specimen → CLEARED (auto-cleared); glare specimen →
    FLAGGED (1 flagged in the queue).

### Epic D — PII & retention

- **D1.** *As a compliance owner*, no extracted value appears in logs unmasked.
  - **AC:** values are masked (`mask_value` / `mask_date`) before logging; the
    masking filter scrubs registered values from every record.
  - **AC:** each request produces an audit record with `retention_policy =
    purge_72h` and a `purge_after` timestamp 72h ahead.

### Epic E — Forensic console (offline)

- **E1.** *As a portfolio reviewer*, I can explore a real pipeline run offline.
  - **AC:** the app imports `web/run.json` via the `@run` alias; every number on
    screen is derived at runtime from that object (none hardcoded in the UI).
  - **AC:** toggling the two documents in the header swaps fields, MRZ table,
    cross-check, verdict, PII line, and timing waterfall.
  - **AC:** the timing waterfall is labeled "timings from GPU reference run;
    demo runs CPU mock".
  - **AC:** `npm run build` (`tsc --noEmit && vite build`) completes cleanly.

### Epic F — Reproducible demo / CI gate

- **F1.** *As a maintainer*, the headline numbers can't silently drift.
  - **AC:** `make demo` asserts the clean specimen's overall confidence `0.97`,
    GPU-reference total `2412ms`, expiry rescued by fallback, and 5/5 check
    digits; and the glare specimen's checksum failure, cross-check mismatch, and
    Vision rescue. It exits non-zero on any break.

---

## 7. Success Metrics

> Only metrics the code and the two committed fixtures actually compute. These
> are properties of the synthetic specimen set, asserted by `scripts/demo.py`
> (CI smoke test) — not a statistical evaluation over a real corpus.

| Metric | Value | How / where computed |
|---|---|---|
| Committed specimens | **2** (clean, handled-failure) | `fixtures/` + `write_run_json` in `scripts/demo.py` |
| TD3 check digits per document | **5** (doc no., DOB, expiry, personal no., composite) | `mrz/checksum.py`; recomputed again in `run.ts` |
| Check digits passing — clean specimen | **5 / 5** | recomputed; `make demo` asserts `mrz_checksum_valid` |
| Check digits failing — glare specimen | **2** (expiry + composite) caught | injected `7`→`1` misread; recomputed in pipeline and in-browser |
| Cross-check mismatch — glare specimen | **1** (`expiry_date`, MRZ vs visual) | `mrz/cross_check.py` → warning |
| Per-field rescue — both specimens | **1** field (`expiry_date`) re-read by Vision fallback | confidence `< 0.85` triggers fallback (`pipeline.py`) |
| Overall confidence — clean specimen | **0.97** | mean of 7 per-field scores; asserted in `make demo` |
| Verdict gate | **CLEARED** (clean) / **FLAGGED** (glare) | `checksum_valid && no warnings` (`pipeline.py` / `ReviewPanel.tsx`) |
| Review-queue count (console) | **1 flagged** of 2 documents | `App.tsx` counts `!checksum_valid` |
| End-to-end latency (**GPU reference, mock-labeled**) | **2.4s** (2,412ms clean) | sum of fixture `gpu_reference_timings_ms`; labeled "demo runs CPU mock" |

**Explicitly *not* claimed:** field-level accuracy on real documents, recall on
real misreads, a manual-review-reduction percentage, throughput, or any
statistic over a real document corpus. The reference latency is a labeled
GPU-run figure, not a measurement of the offline mock (which runs in
microseconds on CPU).

---

## 8. Out of Scope

- **Real document capture / upload UI.** The console renders two committed
  specimens; there is no live image upload or camera path.
- **Real OCR or model inference in the demo.** PaddleOCR/CUDA and the provider
  Vision model are documented seams, off by default, never required.
- **Image preprocessing as code.** Deskew/preprocess is represented as a
  pipeline *stage with a reference timing*, not an implemented CV step in this
  repo.
- **Liveness / face match / document authenticity beyond MRZ.** No portrait
  comparison, hologram, or chip (NFC/eMRTD) verification.
- **Multi-format MRZ.** Only TD3 (passport-size, two 44-char lines) is parsed
  and validated; TD1/TD2 are out of scope.
- **Persistence / storage layer.** Retention is expressed as an audit record
  with a purge deadline; there is no database or actual purge job in the demo.
- **Authentication / rate limiting / multi-tenant concerns** on the API surface.
- **Production deployment / scaling, GPU provisioning** (referenced via Docker
  with NVIDIA runtime in the README; not exercised in the offline demo).
