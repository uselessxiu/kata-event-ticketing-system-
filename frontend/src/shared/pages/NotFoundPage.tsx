import { Link } from 'react-router-dom'
import { usePageTitle } from '../hooks/usePageTitle'

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <div className="card">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3">
        <Link to="/" className="link">
          Back to events
        </Link>
      </p>
    </div>
  )
}
