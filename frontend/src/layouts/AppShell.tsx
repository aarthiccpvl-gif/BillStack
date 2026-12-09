import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export const AppShell = () => {
  const [navOpen, setNavOpen] = useState(false);
  const { pathname } = useLocation();

  /* Following a link is the whole point of the drawer, so arriving somewhere new
     closes it. Keyed on the path rather than on the click, so a redirect lands
     the same way a tap does. */
  useEffect(() => setNavOpen(false), [pathname]);

  return (
    <div className="app-shell">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />

      <div className="app-main">
        <Topbar navOpen={navOpen} onToggleNav={() => setNavOpen((open) => !open)} />
        <main className="app-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
