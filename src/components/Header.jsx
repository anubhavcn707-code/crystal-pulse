import React from 'react';

export function Header({ user, theme, onToggleTheme, onLogout, isDemoStorage }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            CP
          </div>
          <div>
            <div className="brand-title">Crystal Pulse</div>
            <div className="brand-subtitle">Crystal Group Monthly Check-In</div>
          </div>
        </div>

        <div className="header-actions">
          {isDemoStorage && (
            <span className="badge badge-warning" title="Using local demo storage because Supabase env vars are not set">
              Demo Storage
            </span>
          )}

          {user && (
            <div className="user-pill" data-testid="current-user-pill">
              <span>{user.name}</span>
              <span className="role-tag">{user.role}</span>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
              </svg>
            )}
          </button>

          {user && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
              Log out
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
