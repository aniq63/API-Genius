import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'

const GITHUB_URL = 'https://github.com/aniq63/API-Genius'

export default function WorkspaceLayout({
  projects,
  loading,
  onCreate,
  createSignal,
  children,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (createSignal > 0) setMenuOpen(true)
  }, [createSignal])

  const segments = location.pathname.split('/').filter(Boolean)
  const projectId = segments[1]
  const project = projectId ? projects.find((item) => item.id === projectId) : null

  return (
    <div className="workspace-shell">
      <Sidebar
        projects={projects}
        loading={loading}
        onCreate={onCreate}
        createSignal={createSignal}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="workspace-body">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button
              className="menu-toggle"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
            >
              <span />
              <span />
              <span />
            </button>
            <nav className="workspace-breadcrumb" aria-label="Breadcrumb">
              <Link to="/workspace">Workspace</Link>
              {project && (
                <>
                  <span className="crumb-sep">/</span>
                  <Link to={`/workspace/${project.id}`}>{project.name}</Link>
                </>
              )}
              {segments[2] && (
                <>
                  <span className="crumb-sep">/</span>
                  <span className="crumb-current">Run</span>
                </>
              )}
            </nav>
          </div>

          <a
            className="button ghost small"
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
          >
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </header>

        <main className="workspace-content">{children}</main>
      </div>
    </div>
  )
}
