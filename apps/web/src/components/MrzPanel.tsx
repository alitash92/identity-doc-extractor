import type { DocumentRun } from '../run';
import { recomputeChecks, fieldLabel } from '../run';

export default function MrzPanel({ doc }: { doc: DocumentRun }) {
  const { line1, line2, check_digit_positions } = doc.mrz;
  // Recompute every check digit IN THE BROWSER from the MRZ as read — the
  // table below is calculated, not read back from the fixture.
  const checks = recomputeChecks(line2);
  const cdSet = new Set(check_digit_positions);
  const allOk = checks.every((c) => c.ok);

  // Map each check-digit position to whether it passed, so a failed CD on the
  // line renders red.
  const cdOkAt = new Map<number, boolean>();
  check_digit_positions.forEach((pos, ci) => cdOkAt.set(pos, checks[ci]?.ok ?? true));

  const renderLine = (text: string, withCds: boolean) =>
    [...text].map((ch, i) => {
      const isCd = withCds && cdSet.has(i);
      const cls = isCd ? `ch cd ${cdOkAt.get(i) === false ? 'cd-bad' : ''}`.trim() : 'ch';
      return (
        <span key={i} className={cls}>
          {ch}
        </span>
      );
    });

  return (
    <div className="panel mrz-panel">
      <div className="panel-head">
        <h2>Machine-Readable Zone · {doc.mrz.format}</h2>
        <span className="sub">{allOk ? '5/5 check digits recomputed ✓' : 'check digit failure detected'}</span>
      </div>
      <div className="mrz">
        <div className="mrz-tag">
          MRZ as read · check digits recomputed in this page —{' '}
          {allOk ? (
            <span className="okd">{checks.length}/{checks.length} VALID ✓</span>
          ) : (
            <span className="badd">{checks.filter((c) => !c.ok).length} MISMATCH ✗</span>
          )}
        </div>
        <div className="mrz-line">{renderLine(line1, false)}</div>
        <div className="mrz-line">{renderLine(line2, true)}</div>
      </div>

      <table className="cd-table">
        <thead>
          <tr>
            <th>Check digit (7-3-1)</th>
            <th>over</th>
            <th>computed</th>
            <th>read</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {checks.map((c) => (
            <tr key={c.name} className={c.ok ? '' : 'row-bad'}>
              <td>{fieldLabel(c.name)}</td>
              <td className="data">{c.data}</td>
              <td className="num">{c.expected}</td>
              <td className="num">{c.found}</td>
              <td>{c.ok ? <span className="cd-mark ok">CD ✓</span> : <span className="cd-mark bad">CD ✗</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="xcheck">
        <div className="xcheck-head">MRZ ↔ visual-zone cross-check</div>
        {doc.mrz.cross_checks.map((c) => (
          <div className={`xrow ${c.match ? '' : 'xrow-bad'}`} key={c.field}>
            <span className="xf">{fieldLabel(c.field)}</span>
            <span className="xv">
              MRZ <code>{c.mrz_value}</code> {c.match ? '=' : '≠'} visual <code>{c.visual_value}</code>
            </span>
            <span className={`xmark ${c.match ? 'ok' : 'bad'}`}>{c.match ? 'match' : 'mismatch'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
