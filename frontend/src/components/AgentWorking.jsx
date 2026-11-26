const NODE_LABELS = {
  repo_analyzer: { label: 'Repo analyzer', detail: 'Fetching and filtering repository files' },
  codebase_understanding: { label: 'Codebase understanding', detail: 'Finding framework, routes, models and auth' },
  technical_doc_generator: { label: 'Technical doc generator', detail: 'Writing API-specific Markdown sections' },
  senior_software_architect: { label: 'API architect', detail: 'Mapping the public API surface' },
  senior_frontend_developer: { label: 'Docs site builder', detail: 'Building the single-file HTML documentation' },
  test_improve_api: { label: 'QA & improver', detail: 'Checking and fixing the generated site' },
  human_review: { label: 'Human review', detail: 'Waiting for your decision' },
  documentation_optimizer: { label: 'Doc optimizer', detail: 'Applying reviewer feedback' },
  database_commit: { label: 'Database commit', detail: 'Saving the approved documentation' },
}

const NODE_FLOW = {
  technical: [
    'repo_analyzer',
    'codebase_understanding',
    'technical_doc_generator',
    'human_review',
    'database_commit',
  ],
  public_api: [
    'repo_analyzer',
    'codebase_understanding',
    'senior_software_architect',
    'senior_frontend_developer',
    'test_improve_api',
    'human_review',
    'database_commit',
  ],
}

function nodeInfo(key) {
  return NODE_LABELS[key] || { label: key, detail: 'Working in the workflow graph' }
}

export default function AgentWorking({ activeNodes = [], documentationType = 'technical' }) {
  const flow = NODE_FLOW[documentationType] || NODE_FLOW.technical
  const nodes = flow.map((key) => ({ key, ...nodeInfo(key) }))
  const activeIndex = nodes.findIndex((node) => activeNodes.includes(node.key))
  const current = activeIndex >= 0 ? nodes[activeIndex] : null

  return (
    <section className="panel agent-working" aria-live="polite">
      <div className="agent-working-head">
        <div className="agent-core" aria-hidden="true">
          <span className="agent-dot" />
        </div>
        <div>
          <span className="eyebrow accent">Live status</span>
          <h2>Agent is working…</h2>
          <p className="muted">
            The workflow is running through its nodes. The active node is highlighted below.
          </p>
        </div>
      </div>

      <div className="agent-current">
        <span className="agent-current-label">Current node</span>
        <strong>{current ? current.label : 'Starting workflow…'}</strong>
        <span className="agent-now-pill">working now</span>
        <code>{current ? current.key : 'connecting'}</code>
      </div>

      <div className="agent-progress" aria-hidden="true">
        <span />
      </div>

      <div className="agent-steps">
        {nodes.map((node, index) => {
          const state =
            index === activeIndex ? 'active' : index < activeIndex ? 'done' : ''

          return (
            <div
              className={`agent-step${state ? ` ${state}` : ''}`}
              key={node.key}
            >
              <span className="agent-step-dot" aria-hidden="true" />
              <div>
                <strong>{node.label}</strong>
                <span className="agent-node-key">{node.key}</span>
                <span>{node.detail}</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="agent-skeleton" aria-hidden="true">
        <span className="skeleton skeleton-title" />
        <span className="skeleton skeleton-line" />
        <span className="skeleton skeleton-text" />
      </div>
    </section>
  )
}
