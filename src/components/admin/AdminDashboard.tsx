import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Film,
  LogOut,
  Radio,
  Sliders,
  Users,
} from 'lucide-react';
import { apiFetch, subscribeEvents } from '../../lib/api';
import type { AdminOverview, User } from '../../types';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminConfigSchedulesTab } from './AdminConfigSchedulesTab';
import { AdminVideosTab } from './AdminVideosTab';

interface Props {
  user: User;
  onLogout: () => void;
}

type AdminTab = 'overview' | 'users' | 'config' | 'videos';

export const AdminDashboard: React.FC<Props> = ({ user, onLogout }) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [toast, setToast] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiFetch<AdminOverview>('/api/admin/overview');
      setOverview(data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const poll = setInterval(loadOverview, 8000);
    return () => clearInterval(poll);
  }, [loadOverview]);

  useEffect(() => {
    const unsub = subscribeEvents({
      activity_update: () => {
        loadOverview();
      },
      settings_updated: () => {
        loadOverview();
      },
    });
    return unsub;
  }, [loadOverview]);

  async function handleTriggerAlert(targetUserId = 'all') {
    try {
      await apiFetch('/api/admin/trigger-alert', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId,
          title: '¡Es hora de tu Pausa Activa!',
          message:
            'El Administrador te invita a realizar tu pausa activa ahora. Estira, descansa tu vista y recarga energía.',
        }),
      });
      setToast(
        targetUserId === 'all'
          ? 'Alerta sonora de Pausa Activa enviada a todos los usuarios conectados.'
          : 'Alerta sonora de Pausa Activa enviada al colaborador.'
      );
      setTimeout(() => setToast(''), 3500);
    } catch (err: any) {
      alert(err.message);
    }
  }

  const navItems: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'overview', label: 'Dashboard y Monitor', icon: BarChart3 },
    { id: 'users', label: 'Usuarios y Claves', icon: Users },
    { id: 'config', label: 'Tiempos y Agenda', icon: Sliders },
    { id: 'videos', label: 'Videos y Contenido', icon: Film },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-teal-400 flex items-center justify-center shadow-sm">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-slate-900 text-sm sm:text-base leading-tight">
                {overview?.settings?.company_name || 'ActiVamente'} · Panel Administrador
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <span>{user.full_name}</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <Radio className="w-3 h-3 animate-pulse" /> En vivo
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar sesión
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-teal-600 text-teal-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {toast && (
          <div className="mb-5 p-3.5 rounded-2xl bg-teal-600 text-white text-xs sm:text-sm font-bold shadow-md">
            {toast}
          </div>
        )}

        {tab === 'overview' &&
          (overview ? (
            <AdminOverviewTab
              overview={overview}
              onRefresh={loadOverview}
              onTriggerAlert={handleTriggerAlert}
            />
          ) : (
            <div className="py-16 text-center text-sm text-slate-400">
              Cargando métricas y monitor en tiempo real...
            </div>
          ))}

        {tab === 'users' && <AdminUsersTab />}
        {tab === 'config' && <AdminConfigSchedulesTab onSettingsSaved={loadOverview} />}
        {tab === 'videos' && <AdminVideosTab />}
      </main>
    </div>
  );
};
