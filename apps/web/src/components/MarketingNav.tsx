import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';

export default function MarketingNav() {
  const { signedIn } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <nav className="mkt-nav" style={{ position: 'relative' }}>
      <div className="mkt-container mkt-nav-inner">
        <Link to="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
          <div className="mkt-logo-mark">ID</div>
          <span className="mkt-brand-text">ID-Verify<span className="mkt-brand-tag">demo</span></span>
        </Link>

        <div className="mkt-nav-links">
          <a href="/#features" className="mkt-nav-link">Features</a>
          <a href="/#how" className="mkt-nav-link">How it works</a>
          <Link to="/contact" className="mkt-nav-link">Contact</Link>
        </div>

        <div className="mkt-nav-actions">
          {signedIn ? (
            <button
              className="btn btn-primary"
              onClick={() => navigate('/dashboard')}
            >
              Open dashboard
            </button>
          ) : (
            <>
              <Link to="/signin" className="mkt-nav-link">Sign in</Link>
              <Link to="/signin" className="btn btn-primary">Try the Demo</Link>
            </>
          )}
        </div>

        <button
          className="mkt-nav-toggle"
          aria-label="Toggle menu"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            {menuOpen ? (
              <path d="M3 3L15 15M15 3L3 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <>
                <path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </>
            )}
          </svg>
        </button>
      </div>

      <div className={`mkt-nav-mobile${menuOpen ? ' open' : ''}`}>
        <a href="/#features" onClick={() => setMenuOpen(false)}>Features</a>
        <a href="/#how" onClick={() => setMenuOpen(false)}>How it works</a>
        <Link to="/contact" onClick={() => setMenuOpen(false)}>Contact</Link>
        <Link to="/signin" onClick={() => setMenuOpen(false)}>Sign in</Link>
      </div>
    </nav>
  );
}
