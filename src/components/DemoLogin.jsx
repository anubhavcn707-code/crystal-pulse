import React, { useState } from 'react';
import { EMPLOYEES, MANAGER, getUserById } from '../data/directory.js';

export function DemoLogin({ onLogin }) {
  const [selectedUserId, setSelectedUserId] = useState(MANAGER.id);

  function handleSubmit(event) {
    event.preventDefault();
    const user = getUserById(selectedUserId);
    if (user) {
      onLogin(user);
    }
  }

  return (
    <section className="login-wrapper">
      <div className="card">
        <span className="demo-badge">Demo Login</span>
        <h1>Welcome to Crystal Pulse</h1>
        <p className="muted-text">
          Select a Crystal Group profile to explore monthly performance check-ins. No password is
          required for this prototype; your session persists in this browser tab.
        </p>

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="demo-user-select" className="field-label">
              Choose account (demo login)
            </label>
            <select
              id="demo-user-select"
              className="select"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              <optgroup label="Manager (1)">
                <option value={MANAGER.id}>
                  {MANAGER.name} — Manager ({MANAGER.department})
                </option>
              </optgroup>
              <optgroup label="Employees (20)">
                {EMPLOYEES.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} — {emp.title} ({emp.department})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <button type="submit" className="btn btn-primary">
            Sign In to Demo Workspace
          </button>
        </form>
      </div>
    </section>
  );
}
