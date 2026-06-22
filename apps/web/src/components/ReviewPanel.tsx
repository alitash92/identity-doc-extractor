import type { DocumentRun } from '../run';

export default function ReviewPanel({ doc }: { doc: DocumentRun }) {
  const flagged = !doc.mrz.checksum_valid || doc.warnings.length > 0;

  return (
    <div className={`panel review-panel ${flagged ? 'flagged' : 'clear'}`}>
      <div className="panel-head">
        <h2>Validation &amp; Review Routing</h2>
        <span className="sub">
          {flagged ? 'document flagged for human review' : 'auto-cleared · no review needed'}
        </span>
      </div>

      <div className="review-body">
        <div className={`verdict ${flagged ? 'bad' : 'ok'}`}>
          <span className="verdict-dot" />
          {flagged
            ? 'FLAGGED — checksum + cross-check disagreement caught before storage'
            : 'CLEARED — every check digit valid, every zone agrees'}
        </div>

        {doc.warnings.length > 0 ? (
          <ul className="warnings">
            {doc.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        ) : (
          <p className="all-clear">
            All {doc.mrz.checks.length} TD3 check digits recompute to the digits read, and every MRZ
            field matches the visual zone. The one glare-degraded field (
            {doc.engines.fallback_invoked_for.join(', ') || 'none'}) was rescued per-field by the
            Vision fallback rather than failing the document.
          </p>
        )}

        <div className="pii-line">
          <span className="pii-tag">PII</span>
          masked in logs · retention <code>{doc.pii_audit.retention_policy}</code> · purge after{' '}
          <code>{doc.pii_audit.purge_after}</code>
        </div>
        <div className="masked">
          <span className="masked-label">log-safe values</span>
          {Object.entries(doc.masked_fields).map(([k, v]) => (
            <span className="masked-pair" key={k}>
              {k}=<code>{v}</code>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
