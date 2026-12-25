import '@fontsource-variable/noto-sans-thai'
import '@fontsource-variable/inter'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Shell } from './app'
import { DEMO } from './data'
import { Attendance, CurrentSession } from './pages/Attendance'
import { ClassroomPage } from './pages/Classroom'
import { Hours } from './pages/Hours'
import { LayoutEditor } from './pages/LayoutEditor'
import { Layouts } from './pages/Layouts'
import { Overview } from './pages/Overview'
import { ProfilePage } from './pages/Profile'
import { Schedule } from './pages/Schedule'
import { Students } from './pages/Students'

const routes: RouteObject[] = [{
  path: '/',
  element: <Shell />,
  children: [
    { index: true, element: <Overview /> },
    { path: 'attendance', element: <CurrentSession /> },
    { path: 'attendance/:id', element: <Attendance /> },
    { path: 'layouts', element: <Layouts /> },
    { path: 'layouts/:id', element: <LayoutEditor /> },
    { path: 'students', element: <Students /> },
    { path: 'schedule', element: <Schedule /> },
    { path: 'hours', element: <Hours /> },
    { path: 'classroom', element: <ClassroomPage /> },
    { path: 'profile', element: <ProfilePage /> },
    { path: '*', element: <Navigate to="/" replace /> },
  ],
}]
const router = DEMO ? createMemoryRouter(routes) : createBrowserRouter(routes)
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />)
