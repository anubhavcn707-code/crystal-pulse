import React, { useCallback, useState } from 'react';
import { getUserById } from './data/directory.js';
import { isSupabaseConfigured } from './lib/supabaseClient.js';
import { useTheme } from './hooks/useTheme.js';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { Header } from './components/Header.jsx';
import { DemoLogin } from './components/DemoLogin.jsx';
import { ManagerDashboard } from './components/ManagerDashboard.jsx';
import { EmployeeDashboard } from './components/EmployeeDashboard.jsx';
import { ToastContainer } from './components/ToastContainer.jsx';

export const SESSION_STORAGE_KEY = 'crystal_pulse_session_user_id';

export function restoreSessionUser() {
  try {
    const savedId = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!savedId) return null;
    return getUserById(savedId);
  } catch {
    return null;
  }
}

export function App() {
  const [user, setUser] = useState(restoreSessionUser);
  const [toasts, setToasts] = useState([]);
  const { theme, toggleTheme } = useTheme();

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  function handleLogin(selectedUser) {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, selectedUser.id);
    } catch {
      // ignore session storage errors
    }
    setUser(selectedUser);
  }

  function handleLogout() {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore session storage errors
    }
    setUser(null);
  }

  return (
    <ErrorBoundary>
      <div className="app-shell">
        <Header
          user={user}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          isDemoStorage={!isSupabaseConfigured}
        />

        <main className="main-container">
          {!isSupabaseConfigured && user && (
            <div className="config-banner" role="note">
              <span>
                Running with local demo seed data. Set <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> to connect Supabase Postgres.
              </span>
            </div>
          )}

          {!user ? (
            <DemoLogin onLogin={handleLogin} />
          ) : user.role === 'manager' ? (
            <ManagerDashboard user={user} onToast={addToast} />
          ) : (
            <EmployeeDashboard user={user} onToast={addToast} />
          )}
        </main>

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </ErrorBoundary>
  );
}

export default App;
