import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import MarketingNav from '../components/MarketingNav';

export default function SignUp() {
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      signIn({
        name: name || undefined,
        email: email || undefined,
      });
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
            Demo environment — not real authentication. No data is stored or sent anywhere.
          </div>

          <div className="mkt-auth-logo">
            <div className="mkt-logo-mark">ID</div>
            <span className="mkt-brand-text">ID-Verify</span>
          </div>

          <div className="mkt-auth-title">Create your account</div>
          <div className="mkt-auth-sub">Start reviewing identity extractions</div>

          <form onSubmit={handleSubmit}>
            <div className="mkt-form-group">
              <label className="mkt-label" htmlFor="signup-name">Name</label>
              <input
                id="signup-name"
                type="text"
                className="mkt-input"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
            <div className="mkt-form-group">
              <label className="mkt-label" htmlFor="signup-email">Email</label>
              <input
                id="signup-email"
                type="email"
                className="mkt-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="mkt-form-group">
              <label className="mkt-label" htmlFor="signup-password">Password</label>
              <input
                id="signup-password"
                type="password"
                className="mkt-input"
                placeholder="anything works in demo mode"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: 8 }}
            >
              {loading ? <span className="btn-spinner" /> : 'Create account'}
            </button>
          </form>

          <div className="mkt-auth-footer">
            Already have an account? <Link to="/signin">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
