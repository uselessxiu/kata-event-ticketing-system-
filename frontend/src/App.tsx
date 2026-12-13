import { Routes } from 'react-router-dom'
import { adminRoutes } from './admin/routes'
import { organizerRoutes } from './organizer/routes'
import { userRoutes } from './user/routes'

export default function App() {
  return (
    <Routes>
      {adminRoutes}
      {organizerRoutes}
      {userRoutes}
    </Routes>
  )
}
