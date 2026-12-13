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
  api/          # typed fetch wrappers; client.ts adds the token and raises ApiError
  auth/         # AuthProvider (session + localStorage), useAuth, ProtectedRoute/GuestRoute
  components/   # Layout (header/nav), Loading / ErrorMessage
  hooks/        # useApi: load data with loading/error state
  lib/          # formatting helpers, config
  pages/        # Login, Register, Events, EventDetail, MyBookings, NotFound
  types/        # API response types (mirror backend models)
```
