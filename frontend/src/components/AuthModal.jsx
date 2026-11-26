import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext'

export default function AuthModal() {
  const { authMode, closeAuth, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState(authMode || 'login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (authMode) {
      setMode(authMode)
      setError('')
    }
  }, [authMode])

  useEffect(() => {
    if (!authMode) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeAuth()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [authMode, closeAuth])

  if (!authMode) return null

  const switchMode = (next) => {
    setMode(next)
    setError('')
    setPassword('')
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        await register({ name, email, password })
      } else {
        await login({ email, password })
      }
      const target =
        location.pathname.startsWith('/workspace') && location.pathname !== '/workspace'
          ? `${location.pathname}${location.search}`
          : '/workspace'
      setPassword('')
      navigate(target, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={closeAuth}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'login' ? 'Log in' : 'Create an account'}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="modal-close" onClick={closeAuth} aria-label="Close">
          ×
        </button>

        <div className="modal-tabs">
          <button
            className={mode === 'login' ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            Log in
          </button>
          <button
            className={mode === 'register' ? 'active' : ''}
            onClick={() => switchMode('register')}
          >
            Sign up
          </button>
        </div>

        <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        <p className="muted">
          {mode === 'login'
            ? 'Log in to open your documentation workspace.'
            : 'Start turning repositories into documentation in minutes.'}
        </p>

        <form onSubmit={onSubmit} className="form-stack">
          {mode === 'register' && (
            <label>
              <span>Name</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                required
                maxLength={255}
              />
            </label>
          )}

          <label>
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoFocus
              required
            />
          </label>

          <label>
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
              required
              minLength={mode === 'register' ? 8 : 1}
            />
          </label>

          {error && <div className="form-error">{error}</div>}

          <button className="button primary block" type="submit" disabled={busy}>
            {busy
              ? 'Please wait...'
              : mode === 'login'
                ? 'Log in'
                : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  )
}
