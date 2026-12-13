# Event Tickets — frontend

React + TypeScript + Vite.

```bash
cp .env.example .env   # optional; defaults work with the backend on :3000
npm install
npm run dev            # http://localhost:5173 (proxies /api to the backend)
```

## Structure

```
src/
  user/     # customer area (/): routes.tsx, components/, pages/
  admin/    # admin area (/admin): routes.tsx, components/, pages/
  shared/   # used by both: api/, auth/, hooks/, lib/, types/, components/, pages/ (login, not found)
  App.tsx   # mounts the two route trees
```

Rule: `user/` and `admin/` may import from `shared/`, never from each other.

## Authentication

`shared/auth/` holds the single session used by both areas. `useAuth()` gives `user`, `isAdmin`, `hasRole`,
`login`, `register`, `logout` and `sessionExpired`. The token is kept in localStorage; the session ends when
the token expires or the server rejects it, and login/logout sync across tabs.

## Styling

Tailwind CSS v4. Shared button, input, card and link classes are in `src/index.css`; shared components
(`AppShell`, `AuthCard`, `TextField`, `Status`) are in `shared/components/`.
