import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Toast, useToast } from './Toast'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import AuthModal from './components/AuthModal'
import WorkspaceLayout from './components/WorkspaceLayout'
import LandingPage from './pages/LandingPage'
import DashboardPage from './pages/DashboardPage'
import ProjectPage from './pages/ProjectPage'
import ThreadPage from './pages/ThreadPage'
import { projectsApi } from './api'
import { useAuth } from './AuthContext'

export default function App() {
  const { user } = useAuth()
  const { show } = useToast()
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(false)
  const [createSignal, setCreateSignal] = useState(0)

  useEffect(() => {
    if (!user) {
      setProjects([])
      setLoading(false)
      return undefined
    }

    let cancelled = false
    setLoading(true)

    projectsApi
      .list()
      .then((data) => {
        if (!cancelled) setProjects(data)
      })
      .catch(() => {
        if (!cancelled) {
          show({ message: 'Failed to load projects', type: 'error' })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [user, show])

  const handleCreate = async (name) => {
    const project = await projectsApi.create(name)
    setProjects((current) => [project, ...current])
    return project
  }

  const handleDelete = async (id) => {
    await projectsApi.remove(id)
    setProjects((current) => current.filter((item) => item.id !== id))
    show({ message: 'Project deleted', type: 'success' })
  }

  const requestCreate = () => setCreateSignal((value) => value + 1)

  return (
    <div className="app-shell">
      <Toast />
      <Routes>
        <Route
          path="/"
          element={
            <>
              <Navbar />
              <main>
                <LandingPage />
              </main>
            </>
          }
        />
        <Route
          path="/workspace/*"
          element={
            <ProtectedRoute>
              <WorkspaceLayout
                projects={projects}
                loading={loading}
                onCreate={handleCreate}
                createSignal={createSignal}
              >
                <Routes>
                  <Route
                    index
                    element={
                      <DashboardPage
                        projects={projects}
                        loading={loading}
                        onNewProject={requestCreate}
                      />
                    }
                  />
                  <Route
                    path=":projectId"
                    element={<ProjectPage onDelete={handleDelete} />}
                  />
                  <Route path=":projectId/:threadId" element={<ThreadPage />} />
                  <Route path="*" element={<Navigate to="/workspace" replace />} />
                </Routes>
              </WorkspaceLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={<Navigate to={user ? '/workspace' : '/'} replace />}
        />
      </Routes>
      <AuthModal />
    </div>
  )
}
