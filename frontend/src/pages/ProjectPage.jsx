import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { projectsApi, threadsApi } from '../api'
import { useToast } from '../Toast'
import StatusBadge from '../components/StatusBadge'

const INITIAL_FORM = {
  github_url: '',
  documentation_type: 'technical',
}

const TYPES = [
  { value: 'technical', label: 'Technical handbook', hint: 'Markdown, six sections' },
  { value: 'public_api', label: 'Public API site', hint: 'Single-file HTML' },
]

function shortRepo(url = '') {
  return url.replace(/^https?:\/\//, '').replace(/\.git$/, '')
}

export default function ProjectPage({ onDelete }) {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const { show } = useToast()
  const [project, setProject] = useState(null)
  const [threads, setThreads] = useState([])
  const [form, setForm] = useState(INITIAL_FORM)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setNotFound(false)

    Promise.all([projectsApi.get(projectId), threadsApi.list(projectId)])
      .then(([projectData, threadData]) => {
        if (cancelled) return
        setProject(projectData)
        setThreads(threadData)
      })
      .catch((err) => {
        if (cancelled) return
        if (err.status === 404) setNotFound(true)
        else setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [projectId])

  const updateField = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  const createThread = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const thread = await threadsApi.create(projectId, form)
      setThreads((current) => [thread, ...current])
      setForm(INITIAL_FORM)
      show({ message: 'Documentation run created', type: 'success' })
      navigate(`/workspace/${projectId}/${thread.id}`)
    } catch (err) {
      setError(err.message)
      show({ message: err.message, type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const removeThread = async (threadId) => {
    if (!window.confirm('Delete this documentation run?')) return
    setError('')
    try {
      await threadsApi.remove(projectId, threadId)
      setThreads((current) => current.filter((item) => item.id !== threadId))
      show({ message: 'Run deleted', type: 'success' })
    } catch (err) {
      setError(err.message)
      show({ message: err.message, type: 'error' })
    }
  }

  const removeProject = async () => {
    if (!window.confirm('Delete this project and all of its runs?')) return
    try {
      await onDelete(projectId)
      navigate('/workspace')
    } catch (err) {
      show({ message: err.message, type: 'error' })
    }
  }

  if (notFound) {
    return (
      <div className="page">
        <div className="empty-state">
          <strong>Project not found</strong>
          <p className="muted">It may have been deleted or belongs to another account.</p>
          <Link className="button primary" to="/workspace">
            Back to dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <Link to="/workspace" className="back-link">
        ← Back to dashboard
      </Link>

      <header className="page-header">
        <div>
          <span className="eyebrow">Project</span>
          <h1 className="wrap-text">{project ? project.name : 'Loading project…'}</h1>
          <p className="muted">
            {project
              ? `Created ${new Date(project.created_at).toLocaleDateString()} · ${threads.length} documentation run${threads.length === 1 ? '' : 's'}`
              : 'Loading project details…'}
          </p>
        </div>
        <button className="button danger small" onClick={removeProject} disabled={!project}>
          Delete project
        </button>
      </header>

      {error && <div className="form-error">{error}</div>}

      <div className="workspace-grid project-grid">
        <form className="panel create-panel" onSubmit={createThread}>
          <h2>New documentation run</h2>
          <p className="muted">Point the agent at a GitHub repository.</p>

          <label>
            <span>GitHub repository URL</span>
            <input
              type="url"
              value={form.github_url}
              onChange={updateField('github_url')}
              placeholder="https://github.com/owner/repo"
              required
            />
          </label>

          <div className="field-group">
            <span className="field-label">Documentation type</span>
            <div className="segmented">
              {TYPES.map((type) => (
                <button
                  key={type.value}
                  type="button"
                  className={`segment${form.documentation_type === type.value ? ' active' : ''}`}
                  onClick={() =>
                    setForm((current) => ({ ...current, documentation_type: type.value }))
                  }
                >
                  <strong>{type.label}</strong>
                  <span>{type.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <button className="button primary block" type="submit" disabled={busy}>
            {busy ? 'Creating run…' : 'Create run'}
          </button>
        </form>

        <section className="panel">
          <div className="panel-heading">
            <h2>Documentation runs</h2>
            <span className="count-pill">{threads.length}</span>
          </div>

          {loading && <div className="sidebar-hint">Loading runs…</div>}

          {!loading && threads.length === 0 && (
            <div className="empty-state">
              <strong>No runs yet</strong>
              <p className="muted">Add a repository to create your first run.</p>
            </div>
          )}

          <div className="run-list">
            {threads.map((thread) => (
              <article className="run-row" key={thread.id}>
                <Link
                  to={`/workspace/${projectId}/${thread.id}`}
                  className="run-row-main"
                >
                  <span className="run-repo">{shortRepo(thread.github_url)}</span>
                  <span className="run-meta">
                    {thread.documentation_type === 'technical'
                      ? 'Technical handbook'
                      : 'Public API site'}{' '}
                    · {new Date(thread.created_at).toLocaleDateString()}
                  </span>
                </Link>
                <StatusBadge status={thread.status} />
                <button
                  className="icon-button"
                  onClick={() => removeThread(thread.id)}
                  aria-label="Delete documentation run"
                  title="Delete run"
                >
                  ×
                </button>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
