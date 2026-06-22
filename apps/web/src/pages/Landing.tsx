import { Link } from 'react-router-dom';
import MarketingNav from '../components/MarketingNav';
import MarketingFooter from '../components/MarketingFooter';

const features = [
  {
    icon: '🛂',
    bg: 'rgba(103,232,249,0.12)',
    title: 'MRZ parsing + ICAO check-digit validation',
    desc: 'Every TD3 passport MRZ is parsed and all five check digits recomputed using the ICAO 9303 7-3-1 algorithm. Single-character OCR misreads are caught, not stored.',
  },
  {
    icon: '👁️',
    bg: 'rgba(56,189,248,0.12)',
    title: 'Dual-engine OCR + vision fallback',
    desc: 'PaddleOCR reads the full document; any field below the 0.85 confidence threshold is re-read by Claude Vision from a field crop. Field-level rescue, not whole-document failure.',
  },
  {
    icon: '⚖️',
    bg: 'rgba(251,191,36,0.12)',
    title: 'Confidence-gated review',
    desc: '12 of 14 fields clear the 0.85 gate on first pass. Only fields that need a human reach the review queue — no silent guesses in the pipeline.',
  },
  {
    icon: '🔒',
    bg: 'rgba(74,222,128,0.10)',
    title: 'PII handling + purge',
    desc: 'A logging filter masks every extracted value before it reaches a log line. Each request gets a 72-hour purge audit trail.',
  },
];

const pipeline = [
  { num: '1', title: 'Ingest', desc: 'Document arrives as a scan or photo. Preprocessed and deskewed.' },
  { num: '2', title: 'Extract', desc: 'PaddleOCR reads the full document. Fields below the 0.85 confidence threshold go to the Vision fallback.' },
  { num: '3', title: 'Verify', desc: 'All five TD3 check digits recomputed by ICAO 9303 7-3-1. MRZ values cross-checked against visual zone.' },
  { num: '4', title: 'Route', desc: 'High-confidence fields auto-clear. Mismatches and low-confidence fields enter the review queue.' },
];

export default function Landing() {
  return (
    <div className="mkt">
      <MarketingNav />

      {/* Hero */}
      <section className="mkt-hero">
        <div className="mkt-container">
          <div className="mkt-hero-eyebrow">
            <span className="mkt-hero-eyebrow-dot" />
            Identity Document Intelligence
          </div>
          <h1 className="mkt-hero-h1">
            ID-Verify — Identity Document Extraction
          </h1>
          <p className="mkt-hero-sub">
            Dual-engine MRZ parsing with ICAO 9303 check-digit validation, per-field confidence
            gating, and a PII-aware review queue — built for KYC onboarding pipelines.
          </p>
          <div className="mkt-hero-ctas">
            <Link to="/signin" className="btn btn-primary btn-lg">Try the Demo</Link>
            <Link to="/contact" className="btn btn-ghost btn-lg">Get in touch</Link>
          </div>
          <p className="mkt-hero-note">
            Live interactive demo · runs on synthetic ICAO 9303 data · no signup required
          </p>

          {/* Stats strip */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 40, marginTop: 48, flexWrap: 'wrap' }}>
            {[
              { val: '0.97', label: 'avg confidence' },
              { val: '5/5', label: 'check digits' },
              { val: '2.4s', label: 'end-to-end' },
              { val: '0', label: 'API keys' },
            ].map((s) => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent)', fontFamily: 'var(--mono)', letterSpacing: '-0.03em' }}>{s.val}</div>
                <div style={{ fontSize: 11, color: 'var(--mut)', fontFamily: 'var(--font)', marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mkt-features" id="features">
        <div className="mkt-container">
          <div className="mkt-section-label">Capabilities</div>
          <h2 className="mkt-section-h2">Engineered for identity pipeline accuracy</h2>
          <p className="mkt-section-sub">
            From raw scan to verified, review-queued identity fields — deterministically.
          </p>
          <div className="mkt-feature-grid">
            {features.map((f) => (
              <div key={f.title} className="mkt-feature-card">
                <div className="mkt-feature-icon" style={{ background: f.bg }}>
                  {f.icon}
                </div>
                <div className="mkt-feature-title">{f.title}</div>
                <div className="mkt-feature-desc">{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pipeline / How it works */}
      <section className="mkt-how" id="how">
        <div className="mkt-container">
          <div className="mkt-section-label">Pipeline</div>
          <h2 className="mkt-section-h2">How it works</h2>
          <p className="mkt-section-sub">
            Four deterministic stages — each logged, timed, and verifiable in the console.
          </p>
          <div className="mkt-pipeline">
            {pipeline.map((s) => (
              <div key={s.num} className="mkt-pipe-step">
                <div className="mkt-pipe-num">{s.num}</div>
                <div className="mkt-pipe-title">{s.title}</div>
                <div className="mkt-pipe-desc">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA band */}
      <div className="mkt-container">
        <div className="mkt-cta-band">
          <h2>See the extraction console</h2>
          <p>
            Open the interactive extraction console, step through the MRZ verification,
            inspect per-field confidence scores, and see how the review queue routes
            low-confidence fields — all on synthetic ICAO 9303 specimen data.
          </p>
          <Link to="/signup" className="btn btn-primary btn-lg">Get started</Link>
        </div>
      </div>

      <MarketingFooter />
    </div>
  );
}
