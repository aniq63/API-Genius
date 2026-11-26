import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { threadsApi } from '../api'
import { useAuth } from '../AuthContext'
import StatusBadge from '../components/StatusBadge'

function shortRepo(url = '') {
  return url.replace(/^https?:\/\//, '').replace(/\.git$/, '')
}

function StatCard({ label, value, loading, tone = 'blue' }) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {loading ? <span className="skeleton skeleton-title" /> : value}
      </span>
    </div>
  )
}

function RunSkeleton() {
  return (
    <div className="run-list">
      {[0, 1, 2].map((row) => (
        <div className="run-row" key={row}>
          <div className="run-row-main">
            <span className="skeleton skeleton-text" />
            <span className="skeleton skeleton-line" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function DashboardPage({ projects = [], loading = false, onNewProject }) {
  const { user } = useAuth()
  const [runs, setRuns] = useState([])
  const [runsLoading, setRunsLoading] = useState(false)

  useEffect(() => {
    if (!projects.length) {
      setRuns([])
      setRunsLoading(false)
      return undefined
    }

    let cancelled = false
    setRunsLoading(true)

    Promise.all(
      projects.map((project) =>
        threadsApi
          .list(project.id)
          .then((threads) => threads.map((thread) => ({ ...thread, project })))
          .catch(() => []),
      ),
    )
      .then((groups) => {
        if (!cancelled) setRuns(groups.flat())
      })
      .finally(() => {
        if (!cancelled) setRunsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [projects])

  const busy = loading || runsLoading

  const stats = useMemo(
    () => ({
      projects: projects.length,
      runs: runs.length,
      inReview: runs.filter((run) => run.status === 'in_review').length,
      approved: runs.filter((run) => run.status === 'approved').length,
    }),
    [projects.length, runs],
  )

  const recent = useMemo(
    () =>
      [...runs]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 6),
    [runs],
  )

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1>Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</h1>
          <p className="muted">Your projects and documentation runs at a glance.</p>
        </div>
        <button className="button primary" onClick={() => onNewProject?.()}>
          New project
        </button>
      </header>

      <div className="stat-grid">
        <StatCard label="Projects" value={stats.projects} loading={loading} />
        <StatCard label="Documentation runs" value={stats.runs} loading={busy} />
        <StatCard label="Awaiting review" value={stats.inReview} loading={busy} tone="pink" />
        <StatCard label="Published" value={stats.approved} loading={busy} tone="green" />
      </div>

      <div className="workspace-grid dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Recent runs</h2>
            <span className="count-pill">{runs.length}</span>
          </div>

          {busy && <RunSkeleton />}

          {!busy && recent.length === 0 && (
            <div className="empty-state">
              <strong>No documentation runs yet</strong>
              <p className="muted">
                Create a project, add a GitHub repository, and start your first run.
              </p>
              <button className="button primary" onClick={() => onNewProject?.()}>
                Create a project
              </button>
            </div>
          )}

          {!busy && recent.length > 0 && (
            <div className="run-list">
              {recent.map((run) => (
                <Link
                  key={run.id}
                  to={`/workspace/${run.project.id}/${run.id}`}
                  className="run-row"
                >
                  <div className="run-row-main">
                    <span className="run-repo">{shortRepo(run.github_url)}</span>
                    <span className="run-meta">
                      {run.project.name} ·{' '}
                      {run.documentation_type === 'technical'
                        ? 'Technical handbook'
                        : 'Public API site'}
                    </span>
                  </div>
                  <StatusBadge status={run.status} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Projects</h2>
            <span className="count-pill">{projects.length}</span>
          </div>

          {loading && <div className="sidebar-hint">Loading projects…</div>}

          {!loading && projects.length === 0 && (
            <div className="empty-state compact">
              <strong>No projects</strong>
              <p className="muted">Use “New project” to create one.</p>
            </div>
          )}

          <div className="project-mini-list">
            {projects.map((project) => (
              <Link
                key={project.id}
                to={`/workspace/${project.id}`}
                className="project-mini"
              >
                <span className="project-mini-mark">
                  {project.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="project-mini-copy">
                  <strong>{project.name}</strong>
                  <span className="muted small-text">
                    Created {new Date(project.created_at).toLocaleDateString()}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
