import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { run } from '../run';
import PassportPanel from '../components/PassportPanel';
import MrzPanel from '../components/MrzPanel';
import FieldTable from '../components/FieldTable';
import StagePanel from '../components/StagePanel';
import ReviewPanel from '../components/ReviewPanel';

export default function Dashboard() {
  const { signOut, user } = useAuth();
  const navigate = useNavigate();

  const docs = run.documents;
  const params = new URLSearchParams(window.location.search);
  const initialRef = params.get('doc');
  const initialIdx = Math.max(0, docs.findIndex((d) => d.doc_ref === initialRef));
  const [idx, setIdx] = useState<number>(initialIdx);
  const doc = docs[idx];

  // Diagnostic-only: ?fault=1 forces a render fault so the error boundary can
  // be exercised/verified. It does not touch the pipeline or check-digit logic.
  if (params.get('fault') === '1') {
    throw new Error('forced render fault (?fault=1) — error-boundary check');
  }

  const flaggedCount = run.documents.filter((d) => !d.mrz.checksum_valid).length;

  const handleSignOut = () => {
    signOut();
    navigate('/');
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="mark">IDV</div>
        <div className="wordmark">
          ID-<em>VERIFY</em>
        </div>
        <div className="endpoint">
          <b>POST</b> /v1/extract · multipart/form-data → IdentityDocumentV2
        </div>
        <nav className="topnav" aria-label="Specimen selector">
          {docs.map((d, i) => {
            const flagged = !d.mrz.checksum_valid;
            const label = flagged ? 'Handled failure' : 'Clean specimen';
            return (
              <button
                key={d.doc_ref}
                type="button"
                className={i === idx ? 'on' : ''}
                aria-pressed={i === idx}
                onClick={() => setIdx(i)}
              >
                {label}
                {flagged && <span className="nav-badge">FLAG</span>}
              </button>
            );
          })}
        </nav>
        <div className="sysmeta">
          <span>
            Engine mode<b>{run.engine_mode}</b>
          </span>
          <span>
            GPU reference<b>{run.gpu_reference}</b>
          </span>
          <span>
            Review queue<b>{flaggedCount} flagged</b>
          </span>
        </div>
        <div className="dash-user-pill">
          <div>
            <div>{user?.name ?? 'Demo Reviewer'}</div>
            <div className="dash-demo-env">Demo environment</div>
          </div>
          <button className="dash-signout" type="button" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="grid">
        <section className="col col-doc">
          <PassportPanel doc={doc} />
          <MrzPanel doc={doc} />
        </section>

        <section className="col col-fields">
          <FieldTable doc={doc} />
          <ReviewPanel doc={doc} />
        </section>

        <section className="col col-stage">
          <StagePanel doc={doc} />
        </section>
      </main>

      <footer className="footbar">
        <span>
          <span className="pulse" />
          <b>deterministic fixture run</b> · {doc.doc_ref} · {doc.request_id}
        </span>
        <span>
          MRZ check digits recomputed in-browser by the same {run.checksum_algorithm} shipped in{' '}
          <code>idverify.mrz</code>
        </span>
        <span>{run.specimen}</span>
        <span className="grow">
          every value computed by <code>make demo</code> · no API keys · no GPU
        </span>
      </footer>
    </div>
  );
}
