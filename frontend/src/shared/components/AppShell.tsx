import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

interface Props {
  brand: ReactNode
  home: string
  nav: NavItem[]
  /** Shown when nobody is logged in. */
  guestActions?: ReactNode
  /** Shown above every page. */
  notice?: ReactNode
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${
    isActive ? 'bg-indigo-50 text-indigo-900' : 'text-zinc-700 hover:bg-zinc-100'
  }`

/** Header, navigation and main area shared by the user and admin layouts. */
export function AppShell({ brand, home, nav, guestActions, notice }: Props) {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)

  // After in-app navigation, move focus to the new page (not on first load).
  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    mainRef.current?.focus()
  }, [pathname])

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3">
        Skip to content
      </a>
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <Link to={home} className="inline-flex min-h-11 items-center gap-2 font-semibold whitespace-nowrap">
            {brand}
          </Link>
          <div className="ml-auto flex items-center gap-2 sm:order-3">
            {user ? (
              <>
                <span className="hidden text-sm text-zinc-600 md:inline">
                  {user.name}
                  {user.role === 'customer' && user.accountId && <span className="tabular-nums"> · ID {user.accountId}</span>}
                </span>
                <button type="button" className="btn-secondary" onClick={logout}>
                  Log out
                </button>
              </>
            ) : (
              guestActions
            )}
          </div>
          <nav aria-label="Main" className="flex w-full flex-wrap gap-1 sm:w-auto">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto max-w-5xl px-4 py-8 focus:outline-none">
        {notice}
        <Outlet />
      </main>
    </>
  )
}
