import { useEffect } from 'react'
import { useAuth } from '../AuthContext'

export default function ProtectedRoute({ children }) {
  const { user, loading, openAuth } = useAuth()

  useEffect(() => {
    if (!loading && !user) openAuth('login')
  }, [loading, user, openAuth])

  if (loading) {
    return <div className="center-state">Loading your workspace...</div>
  }

  if (!user) {
    return (
      <div className="center-state">
        <p>Please log in to continue.</p>
        <button className="button primary" onClick={() => openAuth('login')}>
          Log in
        </button>
      </div>
    )
  }

  return children
}
