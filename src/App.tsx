import React, { useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from './lib/api';
import type { User } from './types';
import { LoginView } from './components/LoginView';
import { EmployeeDashboard } from './components/EmployeeDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setChecking(false);
      return;
    }
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={setUser} />;
  }

  if (user.role === 'admin') {
    return <AdminDashboard user={user} onLogout={handleLogout} />;
  }

  return <EmployeeDashboard user={user} onLogout={handleLogout} />;
}
