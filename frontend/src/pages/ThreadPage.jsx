import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { threadsApi, workflowApi } from '../api'
import { useToast } from '../Toast'
import StatusBadge from '../components/StatusBadge'
import AgentWorking from '../components/AgentWorking'

const STATUS_COPY = {
  pending: ['Ready to generate', 'Start the agent to analyze the repository and draft documentation.'],
  processing: ['Agent is working', 'Mapping the backend framework, routes, models and auth before drafting the API documentation.'],
  in_review: ['Draft awaiting review', 'Approve to publish, or send feedback so the agent can revise it.'],
  approved: ['Documentation published', 'The approved documentation is saved below.'],
  failed: ['Generation failed', 'Something went wrong. Retry to start a fresh run.'],
}

function shortRepo(url = '') {
  return url.replace(/^https?:\/\//, '').replace(/\.git$/, '')
}

function DocumentationView({ documentation, technical }) {
  if (!technical) {
    return (
      <iframe
        className="docs-frame"
        title="Generated API documentation preview"
        sandbox="allow-scripts"
        srcDoc={typeof documentation === 'string' ? documentation : ''}
      />
    )
  }

  const sections =
    documentation && typeof documentation === 'object'
      ? Object.entries(documentation)
      : []

  return (
    <div className="markdown-list">
      {sections.map(([file, content]) => (
        <article className="markdown-card" key={file}>
          <div className="markdown-file">{file}</div>
          <pre>{content}</pre>
        </article>
      ))}
    </div>
  )
}

export default function ThreadPage() {
  const { projectId, threadId } = useParams()
  const { show } = useToast()
  const [thread, setThread] = useState(null)
  const [docs, setDocs] = useState(null)
  const [review, setReview] = useState(null)
  const [reviewUnavailable, setReviewUnavailable] = useState(false)
  const [activeNodes, setActiveNodes] = useState([])
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const loadDocs = useCallback(async () => {
    try {
      const result = await threadsApi.documentation(projectId, threadId)
      setDocs(result.documentation)
    } catch (err) {
      if (err.status === 404) setDocs(null)
      else setError(err.message)
    }
  }, [projectId, threadId])

  const refreshThread = useCallback(async () => {
    const data = await threadsApi.get(projectId, threadId)
    setThread(data)
    return data
  }, [projectId, threadId])

  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        const data = await threadsApi.get(projectId, threadId)
        if (cancelled) return
        setThread(data)

        if (data.status === 'approved') {
          await loadDocs()
        } else if (data.status === 'in_review') {
          const state = await workflowApi.getReview(threadId).catch(() => null)
          if (cancelled) return
          if (state?.review) {
            setReview(state.review)
            setReviewUnavailable(false)
          } else {
            setReviewUnavailable(true)
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [projectId, threadId, loadDocs])

  useEffect(() => {
    if (thread?.status !== 'processing') return undefined

    let cancelled = false

    async function poll() {
      try {
        const [data, state] = await Promise.all([
          refreshThread(),
          workflowApi.getState(threadId).catch(() => null),
        ])
        if (cancelled) return
        if (state?.active_nodes) setActiveNodes(state.active_nodes)

        if (data.status === 'in_review') {
          const reviewState = await workflowApi.getReview(threadId).catch(() => null)
          if (cancelled) return
          if (reviewState?.review) {
            setReview(reviewState.review)
            setReviewUnavailable(false)
          } else {
            setReviewUnavailable(true)
          }
        } else if (data.status === 'approved' && !cancelled) {
          await loadDocs()
        }
      } catch {
        return
      }
    }

    poll()
    const id = setInterval(poll, 2000)

    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [thread?.status, refreshThread, threadId, loadDocs])

  const generate = async () => {
    setBusy('generate')
    setError('')
    setDocs(null)
    setReview(null)
    setReviewUnavailable(false)
    setActiveNodes([])
    try {
      const result = await workflowApi.run(threadId)
      setReview(result.review)
      const updated = await refreshThread()
      if (result.review) {
        show({ message: 'Draft ready for review', type: 'info' })
      } else if (updated.status === 'approved') {
        await loadDocs()
        show({ message: 'Documentation approved and saved', type: 'success' })
      }
    } catch (err) {
      setError(err.message)
      show({ message: err.message, type: 'error' })
      await refreshThread().catch(() => {})
    } finally {
      setBusy('')
    }
  }

  const submitReview = async (decision) => {
    if (decision === 'feedback' && !feedback.trim()) {
      setError('Describe what should change before sending feedback.')
      return
    }
    setBusy(decision)
    setError('')
    try {
      const result = await workflowApi.review(threadId, {
        status: decision,
        feedback: decision === 'feedback' ? feedback.trim() : '',
      })
      setReview(result.review)
      const updated = await refreshThread()
      setFeedback('')
      if (!result.review) {
        if (updated.status === 'approved') {
          await loadDocs()
          show({ message: 'Documentation published', type: 'success' })
        }
      } else {
        show({ message: 'Revision requested', type: 'info' })
      }
    } catch (err) {
      setError(err.message)
      show({ message: err.message, type: 'error' })
    } finally {
      setBusy('')
    }
  }

  const download = () => {
    if (!docs) return
    const technical = thread?.documentation_type === 'technical'
    const content = technical
      ? Object.entries(docs)
          .map(([file, text]) => `# ${file}\n\n${text}`)
          .join('\n\n---\n\n')
      : docs
    const blob = new Blob([content], {
      type: technical ? 'text/markdown' : 'text/html',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = technical
      ? 'technical-documentation.md'
      : 'api-documentation.html'
    link.click()
    URL.revokeObjectURL(url)
    show({ message: 'Documentation downloaded', type: 'success' })
  }

  if (loading) return <div className="page"><div className="center-state">Loading documentation run…</div></div>

  if (!thread) {
    return (
      <div className="page">
        <div className="empty-state">
          <strong>Run not found</strong>
          <p className="muted">This documentation run could not be loaded.</p>
          <Link to="/workspace" className="button primary">Back to dashboard</Link>
        </div>
      </div>
    )
  }

  const technical = thread.documentation_type === 'technical'
  const [title, description] = STATUS_COPY[thread.status] || STATUS_COPY.pending
  const canGenerate = !review && thread.status !== 'processing'

  const generateLabel =
    busy === 'generate'
      ? 'Working…'
      : thread.status === 'approved'
        ? 'Regenerate'
        : thread.status === 'failed'
          ? 'Retry generation'
          : thread.status === 'in_review'
            ? 'Regenerate draft'
            : 'Start generation'

  return (
    <div className="page">
      <Link to={`/workspace/${projectId}`} className="back-link">
        ← Back to project
      </Link>

      <header className="page-header">
        <div>
          <span className="eyebrow">Documentation run</span>
          <h1 className="wrap-text">{shortRepo(thread.github_url)}</h1>
          <p className="muted">
            {technical ? 'Technical handbook (Markdown)' : 'Public API site (HTML)'} ·{' '}
            Created {new Date(thread.created_at).toLocaleString()}
          </p>
        </div>
        <div className="header-actions">
          <a
            className="button ghost small"
            href={thread.github_url}
            target="_blank"
            rel="noreferrer"
          >
            Repository ↗
          </a>
          <StatusBadge status={thread.status} />
        </div>
      </header>

      {error && <div className="form-error">{error}</div>}

      <section className="panel action-panel">
        <div>
          <h2>{title}</h2>
          <p className="muted">{description}</p>
        </div>
        {canGenerate && (
          <button
            className="button primary"
            onClick={generate}
            disabled={Boolean(busy)}
          >
            {generateLabel}
          </button>
        )}
      </section>

      {thread.status === 'processing' && (
        <AgentWorking
          activeNodes={activeNodes}
          documentationType={thread.documentation_type}
        />
      )}

      {reviewUnavailable && !review && (
        <section className="panel notice-panel">
          <strong>Review draft unavailable</strong>
          <p className="muted">
            This run is marked as awaiting review, but the draft is no longer in the
            workflow checkpoint. Regenerate the draft to continue.
          </p>
        </section>
      )}

      {review && (
        <section className="panel review-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow accent">Human review</span>
              <h2>{review.message || 'Review the generated documentation'}</h2>
            </div>
            <span className="count-pill">Awaiting decision</span>
          </div>
          <p className="muted">
            Approve to publish, or send feedback and the agent will revise the draft
            before asking again.
          </p>

          {review.documentation && (
            <div className="preview-wrap">
              <DocumentationView
                documentation={review.documentation}
                technical={technical}
              />
            </div>
          )}

          <label className="feedback-label">
            <span>Reviewer feedback</span>
            <textarea
              rows={3}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              placeholder="e.g. Add authentication details to the endpoints section"
            />
          </label>

          <div className="review-actions">
            <button
              className="button ghost"
              onClick={() => submitReview('feedback')}
              disabled={Boolean(busy)}
            >
              {busy === 'feedback' ? 'Sending…' : 'Request changes'}
            </button>
            <button
              className="button primary"
              onClick={() => submitReview('approved')}
              disabled={Boolean(busy)}
            >
              {busy === 'approved' ? 'Publishing…' : 'Approve & publish'}
            </button>
          </div>
        </section>
      )}

      {docs && !review && (
        <section className="panel docs-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow accent">Published</span>
              <h2>Generated documentation</h2>
            </div>
            <button className="button ghost small" onClick={download}>
              Download
            </button>
          </div>
          <DocumentationView documentation={docs} technical={technical} />
        </section>
      )}
    </div>
  )
}
