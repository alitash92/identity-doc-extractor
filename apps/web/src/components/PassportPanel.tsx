import type { DocumentRun } from '../run';
import { fieldLabel, pct } from '../run';

/** Human-readable rendering of a few field values for the document face. */
function displayValue(name: string, value: string): string {
  if (name === 'date_of_birth' || name === 'expiry_date') {
    const [y, m, d] = value.split('-');
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    if (y && m && d) return `${d} ${months[Number(m) - 1]} ${y}`;
  }
  if (name === 'nationality') return `UTOPIAN (${value})`;
  return value;
}

const ORDER = ['surname', 'given_names', 'nationality', 'document_number', 'date_of_birth', 'sex', 'expiry_date'];

export default function PassportPanel({ doc }: { doc: DocumentRun }) {
  const byName = Object.fromEntries(doc.fields.map((f) => [f.name, f]));
  const ordered = ORDER.filter((n) => byName[n]).map((n) => byName[n]);

  return (
    <div className="panel doc-panel">
      <div className="panel-head">
        <h2>Input · {doc.image}</h2>
        <span className="sub">detected: {doc.document_type.toUpperCase()} · ICAO 9303 TD3</span>
      </div>
      <div className="passport">
        <div className="pp-head">
          <span>Passport · Passeport</span>
          <span className="spec">ICAO 9303 Specimen</span>
        </div>
        <div className="pp-body">
          <div className="pp-photo">
            <div className="head-c" />
            <div className="shldr" />
          </div>
          <div className="pp-fields">
            {ordered.map((f) => {
              const glare = f.note.toLowerCase().includes('glare') || f.confidence < 0.9;
              const rescued = f.engine.startsWith('claude-vision');
              return (
                <div className="pf" key={f.name}>
                  <div className="lbl">{fieldLabel(f.name)}</div>
                  <span className={`val ${f.confidence >= 0.9 ? 'boxed' : 'boxed warn'}`}>
                    {displayValue(f.name, f.value)}
                  </span>
                  <span className={`tag ${f.confidence >= 0.9 ? '' : 'warn'}`}>
                    {f.name} {f.confidence.toFixed(2)}
                    {rescued ? ' · vision' : glare ? ' · glare' : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="meta-strip">
        <div className="chip">
          <div className="l">MRZ checksum</div>
          <div className={`v ${doc.mrz.checksum_valid ? '' : 'bad'}`}>
            {doc.mrz.checksum_valid
              ? `VALID ${doc.mrz.checks.length}/${doc.mrz.checks.length}`
              : `${doc.mrz.checks.filter((c) => !c.ok).length} FAILED`}
          </div>
        </div>
        <div className="chip">
          <div className="l">Cross-check</div>
          <div className={`v cy ${doc.mrz.cross_checks.every((c) => c.match) ? '' : 'bad'}`}>
            {doc.mrz.cross_checks.every((c) => c.match) ? 'VISUAL ✓ MRZ' : 'MISMATCH'}
          </div>
        </div>
        <div className="chip">
          <div className="l">Overall conf.</div>
          <div className="v">{pct(doc.confidence_overall)}%</div>
        </div>
      </div>
    </div>
  );
}
