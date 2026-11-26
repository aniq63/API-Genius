import { createContext, useCallback, useContext, useMemo, useState } from 'react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const show = useCallback(
    ({ message, type = 'success', duration = 4000 }) => {
      const id = Date.now() + Math.random()
      setToasts((t) => [...t, { id, message, type }])
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration)
    },
    [],
  )

  const dismiss = useCallback(
    (id) => setToasts((t) => t.filter((x) => x.id !== id)),
    [],
  )

  const value = useMemo(
    () => ({ toasts, show, dismiss }),
    [toasts, show, dismiss],
  )

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}

export function Toast() {
  const { toasts, dismiss } = useToast()

  const styleByType = {
    success: { borderColor: 'rgba(111, 214, 180, 0.35)', color: '#6fd6b4' },
    error: { borderColor: 'rgba(252, 115, 212, 0.35)', color: '#ffc7ee' },
    info: { borderColor: 'rgba(2, 151, 222, 0.3)', color: '#38b6f5' },
  }

  return (
    <div className="toast-container">
      {toasts.map((t) => {
        const style = styleByType[t.type] || styleByType.info
        return (
          <div
            key={t.id}
            className="toast"
            style={{ borderColor: style.borderColor }}
            onMouseEnter={() => dismiss(t.id)}
          >
            <span style={{ color: style.color, fontWeight: 800, fontSize: '0.82rem', textTransform: 'uppercase', letterSpacing: '0.08em', marginRight: 8 }}>
              {t.type}
            </span>
            <span style={{ color: t.type === 'error' ? '#ffc7ee' : 'inherit' }}>
              {t.message}
            </span>
          </div>
        )
      })}
    </div>
  )
}
