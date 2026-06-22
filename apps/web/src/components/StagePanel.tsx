import type { DocumentRun } from '../run';

const STAGE_LABELS: Record<string, string> = {
  preprocess_deskew: 'preprocess + deskew',
  paddleocr_gpu: 'PaddleOCR (GPU)',
  mrz_parse_checksum: 'MRZ parse + checksum',
  claude_vision_fallback: 'Claude Vision fallback',
  merge_validate: 'merge + validate',
};

const STAGE_COLORS: Record<string, string> = {
  preprocess_deskew: '#3b9fb3',
  paddleocr_gpu: 'var(--cyan)',
  mrz_parse_checksum: 'var(--ok)',
  claude_vision_fallback: 'var(--violet)',
  merge_validate: 'var(--warn)',
};

/** Compact JSON-ish preview of the response, built from the run object. */
function responsePreview(doc: DocumentRun): string {
  const byName = Object.fromEntries(doc.fields.map((f) => [f.name, f.value]));
  const obj = {
    request_id: doc.request_id,
    document_type: doc.document_type,
    surname: byName.surname,
    given_names: byName.given_names,
    document_number: byName.document_number,
    date_of_birth: byName.date_of_birth,
    sex: byName.sex,
    expiry_date: byName.expiry_date,
    mrz: {
      format: doc.mrz.format,
      checksum_valid: doc.mrz.checksum_valid,
      cross_check: doc.mrz.cross_checks.every((c) => c.match) ? 'visual_zone_match' : 'mismatch_flagged',
    },
    confidence_overall: doc.confidence_overall,
    low_confidence_fields: doc.low_confidence_fields,
    engines: {
      primary: doc.engines.primary,
      fallback: doc.engines.fallback,
      fallback_invoked_for: doc.engines.fallback_invoked_for,
    },
    pii_audit: { masked_in_logs: doc.pii_audit.masked_in_logs, retention_policy: doc.pii_audit.retention_policy },
    processing_ms: doc.total_ms,
  };
  return JSON.stringify(obj, null, 2);
}

export default function StagePanel({ doc }: { doc: DocumentRun }) {
  const total = doc.total_ms;
  const entries = Object.entries(doc.timings_ms);

  return (
    <div className="panel stage-panel">
      <div className="panel-head">
        <h2>Structured Output · Pipeline Timing</h2>
        <span className="sub">Pydantic · IdentityDocumentV2</span>
      </div>

      <pre className="json">{responsePreview(doc)}</pre>

      <div className="wf">
        <h3>Stage timing · GPU reference run</h3>
        {entries.map(([name, ms]) => (
          <div className="wf-row" key={name}>
            <span className="n">{STAGE_LABELS[name] ?? name}</span>
            <span className="wf-track">
              <span
                className="wf-fill"
                style={{ width: `${(ms / total) * 100}%`, background: STAGE_COLORS[name] ?? 'var(--mut)' }}
              />
            </span>
            <span className="ms">{ms.toLocaleString('en-US')}ms</span>
          </div>
        ))}
        <div className="wf-total">
          total <b>{(total / 1000).toFixed(1)}s</b> ({total.toLocaleString('en-US')}ms)
        </div>
        <div className="wf-note">{doc.timing_note}</div>
      </div>
    </div>
  );
}
