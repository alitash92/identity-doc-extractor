import { useState, FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth';
import MarketingNav from '../components/MarketingNav';

export default function SignIn() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string })?.from ?? '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      signIn({ email: email || undefined });
      navigate(from, { replace: true });
    }, 450);
  };

  const handleDemo = () => {
    setLoading(true);
    setTimeout(() => {
      signIn();
      navigate('/dashboard', { replace: true });
    }, 450);
  };

  return (
    <div className="mkt">
      <MarketingNav />
      <div className="mkt-auth">
        <div className="mkt-auth-card">
          <div className="mkt-demo-badge">
            <div className="mkt-demo-badge-dot" />
            Demo environment — not real authentication. Any email and password are accepted.
          </div>

          <div className="mkt-auth-logo">
            <div className="mkt-logo-mark">ID</div>
            <span className="mkt-brand-text">ID-Verify</span>
          </div>

          <div className="mkt-auth-title">Sign in to ID-Verify</div>
          <div className="mkt-auth-sub">Access the extraction console</div>

          <form onSubmit={handleSubmit}>
            <div className="mkt-form-group">
              <label className="mkt-label" htmlFor="signin-email">Email</label>
              <input
                id="signin-email"
                type="email"
                className="mkt-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="mkt-form-group">
              <label className="mkt-label" htmlFor="signin-password">Password</label>
              <input
                id="signin-password"
                type="password"
                className="mkt-input"
                placeholder="anything works"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: 8 }}
            >
              {loading ? <span className="btn-spinner" /> : 'Sign in'}
            </button>
          </form>

          <div className="mkt-divider">or</div>

          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={handleDemo}
            disabled={loading}
          >
            {loading ? <span className="btn-spinner" /> : 'Try the demo (no form needed)'}
          </button>

          <div className="mkt-auth-footer">
            Don't have an account? <Link to="/signup">Create one</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
