import { Routes } from 'react-router-dom'
import { adminRoutes } from './admin/routes'
import { userRoutes } from './user/routes'

export default function App() {
  return (
    <Routes>
      {adminRoutes}
      {userRoutes}
    </Routes>
  )
}
