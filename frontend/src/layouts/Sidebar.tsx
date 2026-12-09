import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import { NAV_GROUPS, navVisibilityPermission } from '@/constants/navigation';
import { Logo } from '@/components/Logo';
import { useAuth } from '@/app/AuthProvider';

/**
 * Rendered from the navigation manifest, filtered by the signed-in user's
 * permissions. The Finance Viewer's narrower application is therefore a consequence
 * of the permission data rather than a second hard-coded menu.
 *
 * Below the `lg` breakpoint the same element becomes a drawer: there is no room
 * for a permanent 244px column on a phone, but hiding it with nothing in its place
 * left the whole application unreachable. One component either way — a second
 * mobile-only menu would be a second thing to keep in step with the manifest.
 */
export const Sidebar = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { hasPermission } = useAuth();
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasPermission(navVisibilityPermission(item))),
  })).filter((group) => group.items.length > 0);

  /* Escape closes it, as it does every other dismissible layer in the app. */
  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  /* Opening the drawer moves focus into it, so a keyboard or screen-reader user
     lands on the menu they just asked for rather than staying behind the scrim. */
  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  /* The page behind must not scroll while the drawer is over it. */
  useEffect(() => {
    if (!open) return undefined;

    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      {open && <div className="app-scrim" onClick={onClose} aria-hidden />}

      <aside
        ref={panelRef}
        className={`app-sidebar${open ? ' is-open' : ''}`}
        aria-hidden={undefined}
      >
        <div className="app-sidebar__head">
          <Link to="/" className="app-sidebar__brand" onClick={onClose}>
            <Logo size={30} />
          </Link>

          <button
            ref={closeRef}
            type="button"
            className="app-sidebar__close d-lg-none"
            aria-label="Close menu"
            onClick={onClose}
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <nav id="main-navigation" className="app-sidebar__nav" aria-label="Main navigation">
          {groups.map((group, groupIndex) => (
            <div key={group.label ?? `group-${groupIndex}`}>
              {group.label && <div className="app-sidebar__group">{group.label}</div>}
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => `app-sidebar__link${isActive ? ' is-active' : ''}`}
                  onClick={onClose}
                >
                  <item.icon size={16} aria-hidden />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="app-sidebar__footer">Internal use only</div>
      </aside>
    </>
  );
};
