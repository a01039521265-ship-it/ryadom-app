import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  BellIcon,
  BrandMark,
  FamilyIcon,
  KitIcon,
  SearchIcon,
  ShoppingBagIcon,
} from './Icons';

export function Layout({ children }: { children: ReactNode }) {
  const { user, family, unreadNotifications, pendingShoppingCount } = useAuth();

  return (
    <div className="app-layout">
      <aside className="sidebar" aria-label="Навигация">
        <div>
          <div className="sidebar-brand">
            <BrandMark size={38} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em' }}>
                Рядом
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {family?.name || 'Семейная аптечка'}
              </div>
            </div>
          </div>

          <nav className="sidebar-nav">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <span className="sidebar-link-left">
                <KitIcon />
                <span>Аптечки</span>
              </span>
            </NavLink>

            <NavLink
              to="/search"
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <span className="sidebar-link-left">
                <SearchIcon />
                <span>Поиск</span>
              </span>
            </NavLink>

            <NavLink
              to="/notifications"
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <span className="sidebar-link-left">
                <BellIcon />
                <span>Сроки</span>
              </span>
              {unreadNotifications > 0 && (
                <span className="sidebar-pill">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/shopping"
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <span className="sidebar-link-left">
                <ShoppingBagIcon />
                <span>Купить</span>
              </span>
              {pendingShoppingCount > 0 && (
                <span className="sidebar-pill sidebar-pill--accent">
                  {pendingShoppingCount > 99 ? '99+' : pendingShoppingCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/family"
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <span className="sidebar-link-left">
                <FamilyIcon />
                <span>Семья</span>
              </span>
            </NavLink>
          </nav>
        </div>

        {user && (
          <div className="sidebar-footer">
            <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
              {user.fullName || user.email}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-subtle)' }}>{user.email}</div>
          </div>
        )}
      </aside>

      <main className="app-main">{children}</main>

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
