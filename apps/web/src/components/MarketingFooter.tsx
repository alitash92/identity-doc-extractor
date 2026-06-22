import { Link } from 'react-router-dom';

export default function MarketingFooter() {
  return (
    <footer className="mkt-footer">
      <div className="mkt-container">
        <div className="mkt-footer-grid">
          <div className="mkt-footer-brand">
            <Link to="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
              <div className="mkt-logo-mark">ID</div>
              <span className="mkt-brand-text" style={{ marginLeft: 9 }}>ID-Verify</span>
            </Link>
            <p className="mkt-footer-tagline">Identity document extraction, done right.</p>
            <p className="mkt-footer-demo">
              Portfolio demo. Runs key-free on synthetic ICAO 9303 specimen data — no real
              identity data, no real authentication, nothing is sent anywhere.
            </p>
          </div>

          <div>
            <div className="mkt-footer-col-title">Product</div>
            <ul className="mkt-footer-links">
              <li><Link to="/dashboard">Dashboard</Link></li>
              <li><Link to="/signin">Sign in</Link></li>
              <li><Link to="/signup">Sign up</Link></li>
            </ul>
          </div>

          <div>
            <div className="mkt-footer-col-title">Company</div>
            <ul className="mkt-footer-links">
              <li><Link to="/contact">Contact</Link></li>
            </ul>
          </div>
        </div>

        <div className="mkt-footer-base">
          <span className="mkt-footer-copy">&copy; {new Date().getFullYear()} ID-Verify — portfolio demo project</span>
          <span className="mkt-footer-stack">React · Vite · TypeScript · Python · ICAO 9303 MRZ</span>
        </div>
      </div>
    </footer>
  );
}
