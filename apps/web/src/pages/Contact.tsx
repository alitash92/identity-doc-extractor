import { useState, FormEvent } from 'react';
import MarketingNav from '../components/MarketingNav';
import MarketingFooter from '../components/MarketingFooter';

export default function Contact() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setSubmitted(true);
    }, 600);
  };

  return (
    <div className="mkt">
      <MarketingNav />

      <section className="mkt-contact">
        <div className="mkt-container">
          <div className="mkt-section-label">Get in touch</div>
          <div className="mkt-contact-grid">
            <div className="mkt-contact-info">
              <h2>Be a part of ID-Verify</h2>
              <p>
                Interested in identity document intelligence? Want to discuss the pipeline,
                the MRZ verification approach, or how this could apply to your KYC onboarding
                use case?
              </p>
              <p style={{ marginTop: 16 }}>
                Fill out the form and we'll get back to you. This is a portfolio demo —
                no messages are actually sent anywhere.
              </p>

              <div className="mkt-demo-badge" style={{ marginTop: 24 }}>
                <div className="mkt-demo-badge-dot" />
                Demo environment — this form does not send any data. It's a UI demonstration only.
              </div>
            </div>

            <div>
              {submitted ? (
                <div className="mkt-success">
                  <div className="mkt-success-icon">✓</div>
                  <h3>Message sent!</h3>
                  <p>
                    Thanks for reaching out.
                    <br /><br />
                    <em style={{ fontSize: '11.5px', color: 'var(--ink-faint)' }}>
                      (This is a demo — no messages are sent anywhere.)
                    </em>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit}>
                  <div className="mkt-form-group">
                    <label className="mkt-label" htmlFor="contact-name">Name</label>
                    <input
                      id="contact-name"
                      type="text"
                      className="mkt-input"
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mkt-form-group">
                    <label className="mkt-label" htmlFor="contact-email">Email</label>
                    <input
                      id="contact-email"
                      type="email"
                      className="mkt-input"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mkt-form-group">
                    <label className="mkt-label" htmlFor="contact-company">
                      Company <span style={{ color: 'var(--ink-faint)', fontWeight: 400 }}>(optional)</span>
                    </label>
                    <input
                      id="contact-company"
                      type="text"
                      className="mkt-input"
                      placeholder="Your company"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                    />
                  </div>
                  <div className="mkt-form-group">
                    <label className="mkt-label" htmlFor="contact-message">Message</label>
                    <textarea
                      id="contact-message"
                      className="mkt-input mkt-textarea"
                      placeholder="Tell us what you're working on..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-block"
                    disabled={loading}
                    style={{ marginTop: 8 }}
                  >
                    {loading ? <span className="btn-spinner" /> : 'Send message'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
