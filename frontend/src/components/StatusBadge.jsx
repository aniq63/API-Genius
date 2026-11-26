const LABELS = {
  pending: 'Pending',
  processing: 'Generating',
  in_review: 'In review',
  approved: 'Approved',
  failed: 'Failed',
}

export default function StatusBadge({ status }) {
  const current = status || 'pending'

  return (
    <span className={`status-badge status-${current}`}>
      {current === 'processing' && <span className="status-pulse" aria-hidden="true" />}
      {LABELS[current] || current}
    </span>
  )
}
