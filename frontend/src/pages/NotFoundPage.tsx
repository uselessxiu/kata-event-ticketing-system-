import { Link } from 'react-router-dom'

export const NotFoundPage = () => (
  <div className="card">
    <h1>Page not found</h1>
    <Link to="/">Back to events</Link>
  </div>
)
