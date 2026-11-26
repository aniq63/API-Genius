import { Link } from 'react-router-dom'
import { useAuth } from '../AuthContext'

const GITHUB_URL = 'https://github.com/aniq63/API-Genius'

const FEATURES = [
  {
    title: 'Repository intelligence',
    body: 'API-Genius reads your codebase, finds the API surface, and maps the architecture before writing a single line of docs.',
  },
  {
    title: 'Two output modes',
    body: 'Generate a six-part technical handbook in Markdown, or a polished single-file public API site with searchable endpoints.',
  },
  {
    title: 'Human review loop',
    body: 'Every draft pauses for your approval. Leave feedback and the agent rewrites only what needs changing, then asks again.',
  },
  {
    title: 'Built for teams',
    body: 'Projects, threads, authentication, and persistent checkpoints keep every run organized and resumable.',
  },
]

const STEPS = [
  ['01', 'Create a project', 'Group related repositories under a workspace project.'],
  ['02', 'Add a repository', 'Paste a GitHub URL and choose technical or public API docs.'],
  ['03', 'Generate & review', 'The agent analyzes, writes, tests, and waits for your approval.'],
  ['04', 'Publish with confidence', 'Approved documentation is saved and ready for your developers.'],
]

export default function LandingPage() {
  const { user, openAuth } = useAuth()

  return (
    <>
      <section className="hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Agentic API documentation</span>
            <h1>
              Documentation that
              <span className="gradient-text"> writes itself.</span>
            </h1>
            <p className="hero-subtitle">
              Point API-Genius at a GitHub repository. It analyzes the code,
              generates developer-friendly documentation, tests it, and waits
              for your approval before publishing.
            </p>
            <div className="hero-actions">
              {user ? (
                <Link className="button primary large" to="/workspace">
                  Open your workspace
                </Link>
              ) : (
                <button
                  className="button primary large"
                  onClick={() => openAuth('register')}
                >
                  Start for free
                </button>
              )}
              <a
                className="button ghost large"
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
              >
                View on GitHub <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div className="hero-meta">
              <span>No credit card</span>
              <span className="dot-separator" />
              <span>Markdown + HTML output</span>
              <span className="dot-separator" />
              <span>Human-in-the-loop</span>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="terminal-card">
              <div className="terminal-top">
                <span className="terminal-dot" />
                <span className="terminal-dot" />
                <span className="terminal-dot" />
                <span className="terminal-title">api-genius / pipeline</span>
              </div>
              <div className="terminal-body">
                <p><span className="prompt">$</span> analyze github.com/owner/repo</p>
                <p className="terminal-ok">✓ codebase mapped — 84 files</p>
                <p><span className="prompt">$</span> generate documentation</p>
                <p className="terminal-ok">✓ 6 sections drafted</p>
                <p className="terminal-ok">✓ HTML validated</p>
                <p className="terminal-review">◆ waiting for human review</p>
              </div>
            </div>
            <div className="floating-card">
              <span className="floating-label">Review status</span>
              <strong>Ready to publish</strong>
              <div className="progress-track">
                <div className="progress-fill" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="section">
        <div className="container">
          <div className="section-heading">
            <span className="eyebrow">What you get</span>
            <h2>From source code to developer documentation</h2>
            <p className="muted">
              One workflow that understands your repository, writes the docs,
              and keeps a human in control.
            </p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <span className="feature-index">{feature.title.slice(0, 2)}</span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="section section-alt">
        <div className="container">
          <div className="section-heading">
            <span className="eyebrow">How it works</span>
            <h2>Four steps to finished docs</h2>
          </div>
          <div className="steps-grid">
            {STEPS.map(([number, title, body]) => (
              <div className="step" key={number}>
                <span className="step-number">{number}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Your next docs draft is one click away</h2>
              <p className="muted">
                Create an account, add a project, and let the agent do the
                reading.
              </p>
            </div>
            {user ? (
              <Link className="button primary large" to="/workspace">
                Go to workspace
              </Link>
            ) : (
              <button
                className="button primary large"
                onClick={() => openAuth('register')}
              >
                Create your account
              </button>
            )}
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="container footer-inner">
          <span>API-Genius — built for developers who ship.</span>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </div>
      </footer>
    </>
  )
}
