import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export function Layout() {
  const { user, logout } = useAuth()

  return (
    <>
      <header className="header">
        <Link to="/" className="brand">
          Event Tickets
        </Link>
        <nav className="nav">
          <NavLink to="/" end>
            Events
          </NavLink>
          {user && <NavLink to="/bookings">My bookings</NavLink>}
        </nav>
        <div className="user-area">
          {user ? (
            <>
              <span className="muted">{user.name}</span>
              <button className="btn btn-secondary" onClick={logout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Log in</Link>
              <Link to="/register" className="btn">
                Sign up
              </Link>
            </>
          )}
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  )
}
