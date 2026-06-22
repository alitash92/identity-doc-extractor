import type { DocumentRun } from '../run';
import { fieldLabel, engineLabel, pct } from '../run';

export default function FieldTable({ doc }: { doc: DocumentRun }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Field Confidence · Engine Attribution</h2>
        <span className="sub">field-level merge · {doc.engines.merge_strategy}</span>
      </div>
      <table className="conf-table">
        <thead>
          <tr>
            <th>Field</th>
            <th>Value</th>
            <th>Confidence</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {doc.fields.map((f) => {
            const e = engineLabel(f.engine);
            const low = f.confidence < 0.9;
            return (
              <tr key={f.name}>
                <td>{fieldLabel(f.name)}</td>
                <td className="fval">{f.value}</td>
                <td className="confcell">
                  <span className="bar">
                    <i className={low ? 'mid' : ''} style={{ width: `${pct(f.confidence)}%` }} />
                  </span>
                  <span className="confnum">{f.confidence.toFixed(2)}</span>
                </td>
                <td>
                  <span className={`src ${e.tone}`}>{e.text}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="conf-foot">
        overall <b>{doc.confidence_overall.toFixed(2)}</b> · mean of {doc.fields.length} per-field
        scores · low-confidence:{' '}
        <span className={doc.low_confidence_fields.length ? 'warn-txt' : ''}>
          {doc.low_confidence_fields.length ? doc.low_confidence_fields.map(fieldLabel).join(', ') : 'none'}
        </span>
        {doc.engines.fallback_invoked_for.length > 0 && (
          <>
            {' '}· vision fallback rescued:{' '}
            <span className="vis-txt">{doc.engines.fallback_invoked_for.map(fieldLabel).join(', ')}</span>
          </>
        )}
      </div>
    </div>
  );
}
