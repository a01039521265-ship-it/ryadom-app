import { useEffect, useRef, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  BellIcon,
  FamilyIcon,
  KitIcon,
  SearchIcon,
  ShoppingBagIcon,
} from './Icons';

export function Layout({ children }: { children: ReactNode }) {
  const { unreadNotifications, pendingShoppingCount } = useAuth();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  return (
    <div className="app-layout">
      <main ref={mainRef} className="app-main">
        {children}
      </main>

      <nav className="bottom-nav" aria-label="Основная навигация">
        <div className="bottom-nav-inner">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'active' : ''}`}
          >
            <KitIcon />
            <span>Аптечки</span>
          </NavLink>

          <NavLink
            to="/search"
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'active' : ''}`}
          >
            <SearchIcon />
            <span>Поиск</span>
          </NavLink>

          <NavLink
            to="/notifications"
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'active' : ''}`}
          >
            <BellIcon />
            {unreadNotifications > 0 && (
              <span className="nav-badge" aria-label={`Непрочитанных: ${unreadNotifications}`}>
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
            <span>Сроки</span>
          </NavLink>

          <NavLink
            to="/shopping"
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'active' : ''}`}
          >
            <ShoppingBagIcon />
            {pendingShoppingCount > 0 && (
              <span
                className="nav-badge"
                style={{ background: 'var(--accent)' }}
                aria-label={`Нужно купить: ${pendingShoppingCount}`}
              >
                {pendingShoppingCount > 99 ? '99+' : pendingShoppingCount}
              </span>
            )}
            <span>Купить</span>
          </NavLink>

          <NavLink
            to="/family"
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'active' : ''}`}
          >
            <FamilyIcon />
            <span>Семья</span>
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
