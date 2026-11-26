import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'
import { useToast } from '../Toast'

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17z" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  )
}

function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export default function Sidebar({
  projects = [],
  loading = false,
  onCreate,
  createSignal = 0,
  open = false,
  onClose,
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { show } = useToast()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)
  const lastSignal = useRef(createSignal)

  const isDashboard = location.pathname === '/workspace'

  useEffect(() => {
    if (createSignal !== lastSignal.current) {
      lastSignal.current = createSignal
      setCreating(true)
    }
  }, [createSignal])

  useEffect(() => {
    if (creating) inputRef.current?.focus()
  }, [creating])

  useEffect(() => {
    setCreating(false)
    setName('')
  }, [location.pathname])

  const handleCreate = async (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    try {
      const project = await onCreate(trimmed)
      setName('')
      setCreating(false)
      show({ message: `Project "${project.name}" created`, type: 'success' })
      navigate(`/workspace/${project.id}`)
    } catch (err) {
      show({ message: err.message, type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <div className="sidebar-head">
        <Link to="/workspace" className="brand" onClick={onClose}>
          <span className="brand-mark">AG</span>
          <span>
            API<span className="brand-dot">.</span>Genius
          </span>
        </Link>
        <button className="sidebar-close" onClick={onClose} aria-label="Close menu">
          ×
        </button>
      </div>

      <nav className="sidebar-nav">
        <span className="sidebar-section-title">Workspace</span>
        <Link
          to="/workspace"
          className={`sidebar-item${isDashboard ? ' active' : ''}`}
          onClick={onClose}
        >
          <span className="sidebar-icon"><GridIcon /></span>
          Dashboard
        </Link>
      </nav>

      <div className="sidebar-projects">
        <div className="sidebar-section-head">
          <span className="sidebar-section-title">Projects</span>
          <button
            className="sidebar-add"
            onClick={() => setCreating((value) => !value)}
            aria-label="New project"
            title="New project"
          >
            +
          </button>
        </div>

        {creating && (
          <form className="sidebar-create" onSubmit={handleCreate}>
            <input
              ref={inputRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Project name"
              maxLength={255}
              required
            />
            <div className="sidebar-create-actions">
              <button type="submit" className="button primary small" disabled={busy}>
                {busy ? 'Creating…' : 'Create'}
              </button>
              <button
                type="button"
                className="button ghost small"
                onClick={() => {
                  setName('')
                  setCreating(false)
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="sidebar-project-list">
          {loading && <div className="sidebar-hint">Loading projects…</div>}

          {!loading && projects.length === 0 && (
            <div className="sidebar-hint">
              No projects yet. Create one to get started.
            </div>
          )}

          {projects.map((project) => {
            const active = location.pathname.startsWith(`/workspace/${project.id}`)
            return (
              <Link
                key={project.id}
                to={`/workspace/${project.id}`}
                className={`sidebar-item${active ? ' active' : ''}`}
                onClick={onClose}
                title={project.name}
              >
                <span className="sidebar-icon"><FolderIcon /></span>
                <span className="sidebar-item-label">{project.name}</span>
              </Link>
            )
          })}
        </div>
      </div>

      <div className="sidebar-foot">
        {user ? (
          <div className="user-card">
            <span className="avatar">{initials(user.name || user.email)}</span>
            <div className="user-card-copy">
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
            <button
              className="icon-button small"
              onClick={handleLogout}
              aria-label="Log out"
              title="Log out"
            >
              <LogoutIcon />
            </button>
          </div>
        ) : (
          <div className="sidebar-hint">Sign in to manage your projects.</div>
        )}
      </div>
    </aside>
  )
}
