/**
 * Typed view of the committed pipeline run (web/run.json), produced by
 * `make demo` (scripts/demo.py → write_run_json). Every number, check digit,
 * and warning the console shows comes from this object at runtime — nothing
 * is hardcoded in the UI, and the check digits are recomputed below from the
 * MRZ as read using the same ICAO 9303 7-3-1 algorithm shipped in
 * idverify.mrz.checksum.
 */
import runData from '@run';

export interface Field {
  name: string;
  value: string;
  confidence: number;
  engine: string;
  bbox: [number, number, number, number];
  cross_checked: boolean;
  note: string;
}

export interface MrzCheck {
  name: string;
  data: string;
  expected: number;
  found: number;
  ok: boolean;
}

export interface CrossCheck {
  field: string;
  mrz_value: string;
  visual_value: string;
  match: boolean;
}

export interface Mrz {
  format: string;
  line1: string;
  line2: string;
  checksum_valid: boolean;
  check_digit_positions: number[];
  checks: MrzCheck[];
  cross_checks: CrossCheck[];
}

export interface PiiAudit {
  request_id: string;
  masked_in_logs: boolean;
  retention_policy: string;
  received_at: string;
  purge_after: string;
}

export interface Engines {
  primary: string;
  fallback: string;
  fallback_invoked_for: string[];
  merge_strategy: string;
}

export interface DocumentRun {
  doc_ref: string;
  request_id: string;
  image: string;
  document_type: string;
  engines: Engines;
  fields: Field[];
  mrz: Mrz;
  confidence_overall: number;
  low_confidence_fields: string[];
  warnings: string[];
  timings_ms: Record<string, number>;
  total_ms: number;
  timing_note: string;
  masked_fields: Record<string, string>;
  pii_audit: PiiAudit;
}

export interface Run {
  generated_at: string;
  engine_mode: string;
  specimen: string;
  gpu_reference: string;
  checksum_algorithm: string;
  documents: DocumentRun[];
}

export const run: Run = runData as Run;

/** Confidence as a 0–100 integer percentage. */
export function pct(confidence: number): number {
  return Math.round(confidence * 100);
}

/**
 * ICAO 9303 7-3-1 check-digit arithmetic, ported verbatim from
 * idverify.mrz.checksum.check_digit. Used to recompute every TD3 check digit
 * client-side from the MRZ as read, so each `CD ✓` on screen is calculated,
 * not asserted.
 */
const WEIGHTS = [7, 3, 1];

export function charValue(ch: string): number {
  if (ch === '<') return 0;
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55; // 'A' -> 10
  throw new Error(`invalid MRZ character: ${ch}`);
}

export function checkDigit(data: string): number {
  let total = 0;
  for (let i = 0; i < data.length; i += 1) {
    total += charValue(data[i]) * WEIGHTS[i % 3];
  }
  return total % 10;
}

/** The five TD3 line-2 fields each check digit covers (0-indexed slices). */
export function recomputeChecks(line2: string): MrzCheck[] {
  const composite = line2.slice(0, 10) + line2.slice(13, 20) + line2.slice(21, 43);
  const defs: Array<{ name: string; data: string; foundIdx: number }> = [
    { name: 'document_number', data: line2.slice(0, 9), foundIdx: 9 },
    { name: 'date_of_birth', data: line2.slice(13, 19), foundIdx: 19 },
    { name: 'expiry_date', data: line2.slice(21, 27), foundIdx: 27 },
    { name: 'personal_number', data: line2.slice(28, 42), foundIdx: 42 },
    { name: 'composite', data: composite, foundIdx: 43 },
  ];
  return defs.map((d) => {
    const expected = checkDigit(d.data);
    const foundCh = line2[d.foundIdx];
    const found = foundCh === '<' ? 0 : Number(foundCh);
    return { name: d.name, data: d.data, expected, found, ok: expected === found };
  });
}

/** Pretty field label: snake_case -> "Date Of Birth". */
const FIELD_LABELS: Record<string, string> = {
  surname: 'Surname',
  given_names: 'Given names',
  document_number: 'Document no.',
  date_of_birth: 'Date of birth',
  sex: 'Sex',
  nationality: 'Nationality',
  expiry_date: 'Date of expiry',
};

export function fieldLabel(name: string): string {
  return FIELD_LABELS[name] ?? name.replace(/_/g, ' ');
}

/** A short, human label for which engine produced a field's final value. */
export function engineLabel(engine: string): { text: string; tone: 'mrg' | 'ocr' | 'vis' } {
  if (engine.startsWith('mrz+visual')) return { text: 'MRZ ✓ VISUAL', tone: 'mrg' };
  if (engine.startsWith('claude-vision')) return { text: 'CLAUDE VISION', tone: 'vis' };
  return { text: 'OCR (PADDLE)', tone: 'ocr' };
}
