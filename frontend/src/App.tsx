import { useEffect } from 'react'
import { Link, NavLink, Outlet, Route, Routes, useLocation } from 'react-router'
import Donate from './pages/Donate'
import Landing from './pages/Landing'
import Volunteer from './pages/Volunteer'

function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const link = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center rounded-full px-4 text-base font-medium sm:px-5 ${isActive ? 'bg-night text-wool' : 'hover:bg-sand'}`

  return (
    <div className="grain flex min-h-dvh flex-col">
      <header className="fixed inset-x-0 top-3 z-30 px-3 sm:top-5">
        <nav className="mx-auto flex max-w-2xl items-center justify-between rounded-full bg-wool p-1.5 pl-5 shadow-[0_8px_30px_rgb(11_22_56/.22)]">
          <Link to="/" className="flex min-h-11 items-center gap-2.5 font-medium tracking-tight whitespace-nowrap">
            <svg viewBox="0 0 20 22" className="hidden h-5 sm:block" aria-hidden>
              <path d="M0 0h20v16H0z" fill="#f5a524" />
              <path d="M0 3h20v3H0zM0 10h20v3H0z" fill="#1f3a8f" />
              <path d="M1.5 16v6M6 16v6M10 16v6M14 16v6M18.5 16v6" stroke="#0b1638" strokeWidth="1.5" />
            </svg>
            Blanket Run
          </Link>
          <div className="flex">
            <NavLink to="/donate" className={link}>Donate</NavLink>
            <NavLink to="/volunteer" className={link}>Volunteer</NavLink>
          </div>
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-20">
        <div className="weave" />
        <div className="bg-night px-4 py-10 text-wool">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4">
            <p className="font-serif text-4xl italic">Pass the warmth on.</p>
            <p className="text-base text-ice">Built for AWS Winter Hacks. Shelters shown are fictional demo data.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="donate" element={<Donate />} />
        <Route path="volunteer" element={<Volunteer />} />
        <Route path="*" element={<Landing />} />
      </Route>
    </Routes>
  )
}
