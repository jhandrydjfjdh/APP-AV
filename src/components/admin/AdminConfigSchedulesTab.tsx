import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Save,
  Sliders,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { DAYS_OF_WEEK, MODULE_LABELS } from '../../lib/format';
import type { Schedule, Settings, User, WellnessModuleId } from '../../types';

const ALL_MODULES: WellnessModuleId[] = [
  'videos',
  'english',
  'mobility',
  'visual',
  'breathing',
  'braingym',
  'ergonomics',
];

interface Props {
  onSettingsSaved: () => void;
}

export const AdminConfigSchedulesTab: React.FC<Props> = ({ onSettingsSaved }) => {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  // New schedule form
  const [title, setTitle] = useState('');
  const [timeHHMM, setTimeHHMM] = useState('10:30');
  const [durationMin, setDurationMin] = useState(10);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [targetType, setTargetType] = useState<'all' | 'department' | 'user'>('all');
  const [targetValue, setTargetValue] = useState('');
  const [message, setMessage] = useState(
    '¡Es hora de tu Pausa Activa! Levántate, estira y recarga tu energía.'
  );

  const loadAll = useCallback(async () => {
    const [sRes, scRes, uRes] = await Promise.all([
      apiFetch<{ settings: Settings }>('/api/settings'),
      apiFetch<{ schedules: Schedule[] }>('/api/schedules'),
      apiFetch<{ users: User[] }>('/api/admin/users'),
    ]);
    setSettings(sRes.settings);
    setSchedules(scRes.schedules || []);
    setUsers((uRes.users || []).filter((u) => u.role === 'user'));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setSavedMsg('');
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSavedMsg('¡Parametrización guardada y sincronizada en tiempo real con el equipo!');
      onSettingsSaved();
      setTimeout(() => setSavedMsg(''), 3500);
    } finally {
      setSavingSettings(false);
    }
  }

  function toggleModule(mod: WellnessModuleId) {
    if (!settings) return;
    const exists = settings.enabled_modules.includes(mod);
    const next = exists
      ? settings.enabled_modules.filter((m) => m !== mod)
      : [...settings.enabled_modules, mod];
    if (next.length === 0) return;
    setSettings({ ...settings, enabled_modules: next });
  }

  function toggleDay(dayId: number) {
    setDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  }

  async function createSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !timeHHMM) return;
    await apiFetch('/api/admin/schedules', {
      method: 'POST',
      body: JSON.stringify({
        title,
        time_hhmm: timeHHMM,
        days: days.length ? days : [1, 2, 3, 4, 5],
        target_type: targetType,
        target_value: targetType === 'all' ? '' : targetValue,
        message,
        duration_min: durationMin,
        active: true,
      }),
    });
    setTitle('');
    await loadAll();
  }

  async function toggleScheduleActive(sc: Schedule) {
    await apiFetch(`/api/admin/schedules/${sc.id}`, {
      method: 'PUT',
      body: JSON.stringify({ active: !sc.active }),
    });
    await loadAll();
  }

  async function deleteSchedule(id: number) {
    if (!window.confirm('¿Eliminar este horario agendado?')) return;
    await apiFetch(`/api/admin/schedules/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  if (!settings) {
    return <div className="p-8 text-center text-sm text-slate-400">Cargando configuración...</div>;
  }

  const departments = Array.from(new Set(users.map((u) => u.department).filter(Boolean)));

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Left: Time Parameterization & Active Modules */}
      <form
        onSubmit={saveSettings}
        className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 space-y-5 shadow-sm h-fit"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-slate-900">
              Parametrización de Tiempos y Módulos
            </h3>
            <p className="text-xs text-slate-500">
              Define los tiempos permitidos por estado según las guías de ergonomía y salud laboral.
            </p>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700">Nombre de la organización / app</label>
          <input
            value={settings.company_name}
            onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div className="p-3.5 rounded-2xl bg-teal-50/60 border border-teal-200/70">
            <label className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Pausa Activa (min)
            </label>
            <input
              type="number"
              min={3}
              max={60}
              value={settings.pausa_activa_min}
              onChange={(e) =>
                setSettings({ ...settings, pausa_activa_min: Number(e.target.value) })
              }
              className="mt-1.5 w-full px-3 py-1.5 rounded-xl border border-teal-200 bg-white font-mono-num text-sm font-bold"
            />
            <span className="text-[10px] text-teal-700">Recomendado OMS: 5–10 min cada 2h</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/70">
            <label className="text-xs font-bold text-amber-900">Hora de Almuerzo (min)</label>
            <input
              type="number"
              min={15}
              max={180}
              value={settings.almuerzo_min}
              onChange={(e) => setSettings({ ...settings, almuerzo_min: Number(e.target.value) })}
              className="mt-1.5 w-full px-3 py-1.5 rounded-xl border border-amber-200 bg-white font-mono-num text-sm font-bold"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-200/70">
            <label className="text-xs font-bold text-sky-900">Idas al Baño (min)</label>
            <input
              type="number"
              min={3}
              max={30}
              value={settings.bano_min}
              onChange={(e) => setSettings({ ...settings, bano_min: Number(e.target.value) })}
              className="mt-1.5 w-full px-3 py-1.5 rounded-xl border border-sky-200 bg-white font-mono-num text-sm font-bold"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-violet-50/60 border border-violet-200/70">
            <label className="text-xs font-bold text-violet-900">Tiempo de Break (min)</label>
            <input
              type="number"
              min={5}
              max={60}
              value={settings.break_min}
              onChange={(e) => setSettings({ ...settings, break_min: Number(e.target.value) })}
              className="mt-1.5 w-full px-3 py-1.5 rounded-xl border border-violet-200 bg-white font-mono-num text-sm font-bold"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-200/70">
            <label className="text-xs font-bold text-rose-900">Alerta seguimiento Falla (min)</label>
            <input
              type="number"
              min={5}
              max={120}
              value={settings.falla_alert_min}
              onChange={(e) =>
                setSettings({ ...settings, falla_alert_min: Number(e.target.value) })
              }
              className="mt-1.5 w-full px-3 py-1.5 rounded-xl border border-rose-200 bg-white font-mono-num text-sm font-bold"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
            <label className="text-xs font-bold text-slate-800">Recordatorio cada (min)</label>
            <input
              type="number"
              min={30}
              max={240}
              value={settings.auto_reminder_interval_min}
              onChange={(e) =>
                setSettings({ ...settings, auto_reminder_interval_min: Number(e.target.value) })
              }
              className="mt-1.5 w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono-num text-sm font-bold"
            />
          </div>
        </div>

        {/* Enabled wellness modules */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-700">
            Módulos de Pausa Activa habilitados para los usuarios
          </label>
          <div className="grid grid-cols-2 gap-2">
            {ALL_MODULES.map((m) => {
              const on = settings.enabled_modules.includes(m);
              return (
                <label
                  key={m}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    on
                      ? 'bg-teal-50 border-teal-300 text-teal-900'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleModule(m)}
                    className="accent-teal-600"
                  />
                  {MODULE_LABELS[m]}
                </label>
              );
            })}
          </div>
        </div>

        {savedMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedMsg}
          </div>
        )}

        <button
          disabled={savingSettings}
          type="submit"
          className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {savingSettings ? 'Guardando...' : 'Guardar Parametrización'}
        </button>
      </form>

      {/* Right: Active Break Scheduler */}
      <div className="lg:col-span-6 space-y-5">
        <form
          onSubmit={createSchedule}
          className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900">Agendar Horario de Pausa Activa</h3>
              <p className="text-xs text-slate-500">
                A la hora programada, sonará una notificación con aviso en la pantalla del usuario.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700">Nombre de la pausa *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Pausa Activa Media Mañana"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Hora *</label>
              <input
                required
                type="time"
                value={timeHHMM}
                onChange={(e) => setTimeHHMM(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num text-sm font-bold"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Duración (min)</label>
              <input
                type="number"
                min={3}
                max={30}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Aplica para</label>
              <select
                value={targetType}
                onChange={(e) => {
                  setTargetType(e.target.value as any);
                  setTargetValue('');
                }}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="all">Todo el equipo</option>
                <option value="department">Un Área</option>
                <option value="user">Un Usuario</option>
              </select>
            </div>
            {targetType === 'department' && (
              <div>
                <label className="text-xs font-bold text-slate-700">Área</label>
                <select
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Selecciona...</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {targetType === 'user' && (
              <div>
                <label className="text-xs font-bold text-slate-700">Colaborador</label>
                <select
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Selecciona...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">Días de la semana</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {DAYS_OF_WEEK.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => toggleDay(d.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                    days.includes(d.id)
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  {d.short}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">Mensaje de la notificación</label>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Agendar Pausa Activa
          </button>
        </form>

        {/* Scheduled list */}
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-600" />
            Horarios Programados ({schedules.length})
          </h4>
          <div className="space-y-2.5">
            {schedules.map((sc) => (
              <div
                key={sc.id}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                  sc.active
                    ? 'bg-slate-50/70 border-slate-200'
                    : 'bg-slate-50/30 border-slate-100 opacity-60'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-sm font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg">
                      {sc.time_hhmm}
                    </span>
                    <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                      {sc.title}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {sc.duration_min} min ·{' '}
                    {sc.target_type === 'all'
                      ? 'Todo el equipo'
                      : sc.target_type === 'department'
                        ? `Área: ${sc.target_value}`
                        : `Usuario #${sc.target_value}`}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleScheduleActive(sc)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      sc.active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {sc.active ? 'Activo' : 'Pausado'}
                  </button>
                  <button
                    onClick={() => deleteSchedule(sc.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Eliminar horario"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
