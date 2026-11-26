import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'

const GITHUB_URL = 'https://github.com/aniq63/API-Genius'

export default function Navbar() {
  const { user, logout, openAuth } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to={user ? '/workspace' : '/'} className="brand">
          <span className="brand-mark">AG</span>
          <span>
            API<span className="brand-dot">.</span>Genius
          </span>
        </Link>

        <nav className="topbar-nav">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </nav>

        <div className="topbar-actions">
          {user ? (
            <>
              <span className="user-chip">{user.name}</span>
              <button className="button ghost small" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button className="button ghost small" onClick={() => openAuth('login')}>
                Log in
              </button>
              <button className="button primary small" onClick={() => openAuth('register')}>
                Sign up
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
