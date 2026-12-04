import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Coffee,
  Droplets,
  HeartPulse,
  Laptop,
  LogOut,
  Play,
  Square,
  Utensils,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { apiFetch, subscribeEvents } from '../lib/api';
import {
  formatClockSeconds,
  formatShortTime,
  MODULE_LABELS,
  STATE_META,
} from '../lib/format';
import {
  playBreakAlertChime,
  playOvertimeBeep,
  playSoftCompleteChime,
  requestNotificationPermission,
  showBrowserNotification,
} from '../lib/sound';
import type {
  ActivityLog,
  ActivityType,
  BreakAlertPayload,
  Schedule,
  Settings,
  User,
  VideoItem,
  WorkSession,
} from '../types';
import { BreakAlertModal } from './BreakAlertModal';
import { WellnessHub } from './wellness/WellnessHub';

interface Props {
  user: User;
  onLogout: () => void;
}

const ISSUE_PRESETS = [
  'Caída o inestabilidad de Internet',
  'Corte de energía eléctrica',
  'Falla en computador / periféricos',
  'Error en VPN / sistema corporativo',
  'Otro inconveniente técnico',
];

export const EmployeeDashboard: React.FC<Props> = ({ user, onLogout }) => {
  const [session, setSession] = useState<WorkSession | null>(null);
  const [currentActivity, setCurrentActivity] = useState<ActivityLog | null>(null);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Clock & timers
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Modals
  const [activeAlert, setActiveAlert] = useState<BreakAlertPayload | null>(null);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueCategory, setIssueCategory] = useState(ISSUE_PRESETS[0]);
  const [issueNote, setIssueNote] = useState('');
  const [showWellnessBrowse, setShowWellnessBrowse] = useState(false);

  const triggeredKeysRef = useRef<Set<string>>(new Set());
  const overtimeAlertedIdRef = useRef<number | null>(null);
  const snoozeTimeoutRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [statusRes, schedRes, vidRes] = await Promise.all([
        apiFetch<{
          session: WorkSession | null;
          currentActivity: ActivityLog | null;
          logs: ActivityLog[];
          settings: Settings;
          latestAlert?: BreakAlertPayload | null;
        }>('/api/work/status'),
        apiFetch<{ schedules: Schedule[] }>('/api/schedules'),
        apiFetch<{ videos: VideoItem[] }>('/api/videos'),
      ]);
      setSession(statusRes.session);
      setCurrentActivity(statusRes.currentActivity);
      setLogs(statusRes.logs || []);
      setSettings(statusRes.settings);
      setSchedules(schedRes.schedules || []);
      setVideos(vidRes.videos || []);

      if (statusRes.latestAlert && !triggeredKeysRef.current.has(statusRes.latestAlert.id)) {
        triggeredKeysRef.current.add(statusRes.latestAlert.id);
        setActiveAlert(statusRes.latestAlert);
        if (soundEnabled) playBreakAlertChime();
        showBrowserNotification(statusRes.latestAlert.title, statusRes.latestAlert.message);
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar datos de jornada');
    } finally {
      setLoading(false);
    }
  }, [soundEnabled]);

  useEffect(() => {
    loadData();
    requestNotificationPermission();
    const poll = setInterval(loadData, 10000);
    return () => clearInterval(poll);
  }, [loadData]);

  // 1-second live tick
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // SSE subscription for live admin alerts & settings/schedule updates
  useEffect(() => {
    const unsub = subscribeEvents({
      pausa_alert: (payload: BreakAlertPayload) => {
        setActiveAlert(payload);
        if (soundEnabled) playBreakAlertChime();
        showBrowserNotification(payload.title, payload.message);
      },
      settings_updated: () => {
        loadData();
      },
      schedules_updated: () => {
        loadData();
      },
    });
    return () => {
      unsub();
      if (snoozeTimeoutRef.current) window.clearTimeout(snoozeTimeoutRef.current);
    };
  }, [loadData, soundEnabled]);

  // Check scheduled active break times every 15 seconds while shift is active
  useEffect(() => {
    if (!session || currentActivity?.type === 'pausa_activa') return;

    const checkSchedules = () => {
      const d = new Date();
      const dayOfWeek = d.getDay();
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const dateKey = d.toISOString().slice(0, 10);

      for (const s of schedules) {
        if (!s.active) continue;
        if (!s.days.includes(dayOfWeek)) continue;
        if (s.time_hhmm === hhmm) {
          const triggerKey = `${dateKey}-${s.id}-${hhmm}`;
          if (!triggeredKeysRef.current.has(triggerKey)) {
            triggeredKeysRef.current.add(triggerKey);
            const payload: BreakAlertPayload = {
              id: triggerKey,
              title: '¡Es hora de tu Pausa Activa!',
              message: s.message || s.title,
              duration_min: s.duration_min || settings?.pausa_activa_min || 10,
            };
            setActiveAlert(payload);
            if (soundEnabled) playBreakAlertChime();
            showBrowserNotification(payload.title, payload.message);
          }
        }
      }
    };

    checkSchedules();
    const t = setInterval(checkSchedules, 15000);
    return () => clearInterval(t);
  }, [session, currentActivity?.type, schedules, settings?.pausa_activa_min, soundEnabled]);

  // Overtime beep alert when current parameterized state exceeds allowed time
  const elapsedActivitySec = useMemo(() => {
    if (!currentActivity) return 0;
    return Math.max(0, Math.floor((nowMs - new Date(currentActivity.started_at).getTime()) / 1000));
  }, [currentActivity, nowMs]);

  const remainingSec = useMemo(() => {
    if (!currentActivity || !currentActivity.allowed_seconds) return null;
    return currentActivity.allowed_seconds - elapsedActivitySec;
  }, [currentActivity, elapsedActivitySec]);

  const isExceeded = remainingSec !== null && remainingSec < 0;

  useEffect(() => {
    if (isExceeded && currentActivity && overtimeAlertedIdRef.current !== currentActivity.id) {
      overtimeAlertedIdRef.current = currentActivity.id;
      if (soundEnabled) playOvertimeBeep();
    }
  }, [isExceeded, currentActivity, soundEnabled]);

  const workdayElapsedSec = useMemo(() => {
    if (!session) return 0;
    return Math.max(0, Math.floor((nowMs - new Date(session.started_at).getTime()) / 1000));
  }, [session, nowMs]);

  const nextSchedule = useMemo(() => {
    const d = new Date(nowMs);
    const todayDow = d.getDay();
    const curHHMM = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const todayList = schedules
      .filter((s) => s.active && s.days.includes(todayDow))
      .sort((a, b) => a.time_hhmm.localeCompare(b.time_hhmm));
    return todayList.find((s) => s.time_hhmm >= curHHMM) || todayList[0] || null;
  }, [schedules, nowMs]);

  async function handleStartWork() {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/work/start', { method: 'POST' });
      if (soundEnabled) playSoftCompleteChime();
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleEndWork() {
    if (!window.confirm('¿Deseas finalizar tu jornada de trabajo de hoy?')) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/work/end', { method: 'POST' });
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleChangeState(type: ActivityType, detail = '', moduleUsed = '') {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/work/state', {
        method: 'POST',
        body: JSON.stringify({ type, detail, module_used: moduleUsed }),
      });
      if (type === 'pausa_activa') {
        setActiveAlert(null);
      }
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitIssue(e: React.FormEvent) {
    e.preventDefault();
    const text = issueNote.trim() ? `${issueCategory}: ${issueNote.trim()}` : issueCategory;
    setShowIssueModal(false);
    setIssueNote('');
    await handleChangeState('falla', text);
  }

  function triggerTestAlert() {
    const payload: BreakAlertPayload = {
      id: `test-${Date.now()}`,
      title: '¡Es hora de tu Pausa Activa!',
      message:
        'Aviso de prueba: levántate del escritorio, estira cuello y muñecas, o elige un módulo de desconexión.',
      duration_min: settings?.pausa_activa_min || 10,
    };
    setActiveAlert(payload);
    if (soundEnabled) playBreakAlertChime();
    showBrowserNotification(payload.title, payload.message);
  }

  function handleSnooze() {
    const current = activeAlert;
    setActiveAlert(null);
    if (!current) return;
    snoozeTimeoutRef.current = window.setTimeout(() => {
      setActiveAlert({ ...current, id: `snooze-${Date.now()}` });
      if (soundEnabled) playBreakAlertChime();
    }, 5 * 60 * 1000);
  }

  if (loading || !settings) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        Cargando tu espacio de trabajo...
      </div>
    );
  }

  const currentType: ActivityType | 'offline' = session
    ? currentActivity?.type || 'working'
    : 'offline';
  const meta = STATE_META[currentType];
  const isInPausaActiva = session && currentType === 'pausa_activa';
  const pausasCompletedToday = logs.filter((l) => l.type === 'pausa_activa').length;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-slate-900 leading-tight text-sm sm:text-base">
                {settings.company_name}
              </div>
              <div className="text-xs text-slate-500">
                Hola, <strong className="text-slate-700">{user.full_name}</strong> ·{' '}
                {user.department}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={triggerTestAlert}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-800 text-xs font-semibold transition cursor-pointer"
              title="Probar notificación sonora de Pausa Activa"
            >
              <Bell className="w-3.5 h-3.5" />
              Probar aviso
            </button>
            <button
              onClick={() => setSoundEnabled((s) => !s)}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                soundEnabled
                  ? 'border-slate-200 bg-white text-teal-700 hover:bg-slate-50'
                  : 'border-rose-200 bg-rose-50 text-rose-600'
              }`}
              title={soundEnabled ? 'Sonido activado' : 'Sonido silenciado'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            {error}
          </div>
        )}

        {/* Basic Info Strip (Strictly employee's own basic info) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-600" />
              Hora de conexión
            </div>
            <div className="font-mono-num text-xl font-extrabold text-slate-900 mt-1.5">
              {session ? formatShortTime(session.started_at) : 'Sin iniciar'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Turno: {user.shift_label}</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5 text-emerald-600" />
              Tiempo en jornada
            </div>
            <div className="font-mono-num text-xl font-extrabold text-slate-900 mt-1.5">
              {session ? formatClockSeconds(workdayElapsedSec) : '00:00'}
            </div>
            <div className="mt-1">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                {meta.shortLabel}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-indigo-600" />
              Próxima Pausa Activa
            </div>
            <div className="font-mono-num text-xl font-extrabold text-slate-900 mt-1.5">
              {nextSchedule ? nextSchedule.time_hhmm : 'Libre'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              {nextSchedule ? nextSchedule.title : 'Según tu ritmo cada 2h'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-sky-600" />
              Bienestar Hoy
            </div>
            <div className="font-mono-num text-xl font-extrabold text-slate-900 mt-1.5">
              {pausasCompletedToday}{' '}
              <span className="text-xs font-semibold text-slate-400">pausas</span> ·{' '}
              {session?.hydration_glasses || 0}{' '}
              <span className="text-xs font-semibold text-slate-400">vasos</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Meta OMS: mín. 2 pausas/día</div>
          </div>
        </div>

        {/* MAIN MODULE: START WORKDAY OR ACTIVE FLOW CONTROL */}
        {!session ? (
          <div className="bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 text-white rounded-3xl p-8 sm:p-10 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full text-emerald-200">
                Módulo de Ingreso Diario
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-3 tracking-tight">
                ¿Listo para comenzar tu día remoto?
              </h2>
              <p className="text-teal-100/90 text-sm sm:text-base mt-2 leading-relaxed">
                Presiona <strong>Iniciar Hora de Trabajo</strong> para registrar tu hora de
                conexión, habilitar el control de pausas parametrizadas y recibir tus avisos con
                sonido en los horarios agendados.
              </p>
            </div>
            <button
              disabled={busy}
              onClick={handleStartWork}
              className="shrink-0 inline-flex items-center gap-3 px-7 py-4 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-base shadow-xl shadow-emerald-950/30 transition active:scale-95 cursor-pointer disabled:opacity-60"
            >
              <Play className="w-5 h-5 fill-current" />
              Iniciar Hora de Trabajo
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Active state banner + timer */}
            <div
              className={`p-5 sm:p-6 border-b flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                isExceeded
                  ? 'bg-rose-50 border-rose-200'
                  : currentType === 'pausa_activa'
                    ? 'bg-teal-50/80 border-teal-200'
                    : currentType === 'falla'
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-slate-50/70 border-slate-100'
              }`}
            >
              <div className="flex items-start sm:items-center gap-4">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                    isExceeded
                      ? 'bg-rose-600 text-white animate-pulse'
                      : currentType === 'working'
                        ? 'bg-emerald-600 text-white'
                        : currentType === 'pausa_activa'
                          ? 'bg-teal-600 text-white'
                          : currentType === 'falla'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                  }`}
                >
                  {currentType === 'working' ? (
                    <Laptop className="w-6 h-6" />
                  ) : currentType === 'pausa_activa' ? (
                    <HeartPulse className="w-6 h-6" />
                  ) : currentType === 'falla' ? (
                    <AlertTriangle className="w-6 h-6" />
                  ) : (
                    <Clock className="w-6 h-6" />
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Estado actual
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {isExceeded && (
                      <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-rose-600 text-white">
                        ¡Tiempo parametrizado excedido!
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-600 mt-1">
                    Desde las <strong>{formatShortTime(currentActivity?.started_at)}</strong>
                    {currentActivity?.detail ? ` · ${currentActivity.detail}` : ''}
                  </div>
                </div>
              </div>

              {/* Live Timer readout */}
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {remainingSec !== null
                      ? isExceeded
                        ? 'Tiempo excedido'
                        : 'Tiempo restante'
                      : 'Tiempo en estado'}
                  </div>
                  <div
                    className={`font-mono-num text-3xl font-extrabold ${
                      isExceeded ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {remainingSec !== null
                      ? formatClockSeconds(remainingSec)
                      : formatClockSeconds(elapsedActivitySec)}
                  </div>
                  {currentActivity && currentActivity.allowed_seconds > 0 && (
                    <div className="text-[11px] text-slate-400">
                      Límite configurado: {Math.round(currentActivity.allowed_seconds / 60)} min
                    </div>
                  )}
                </div>

                {currentType !== 'working' ? (
                  <button
                    disabled={busy}
                    onClick={() => handleChangeState('working', 'Retorno a labores')}
                    className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    Volver al Trabajo
                  </button>
                ) : (
                  <button
                    disabled={busy}
                    onClick={handleEndWork}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-700 font-semibold text-xs transition cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Finalizar Jornada
                  </button>
                )}
              </div>
            </div>

            {/* Progress bar for parameterized states */}
            {currentActivity && currentActivity.allowed_seconds > 0 && (
              <div className="h-1.5 w-full bg-slate-100">
                <div
                  className={`h-full transition-all duration-500 ${
                    isExceeded ? 'bg-rose-500' : 'bg-teal-500'
                  }`}
                  style={{
                    width: `${Math.min(100, (elapsedActivitySec / currentActivity.allowed_seconds) * 100)}%`,
                  }}
                />
              </div>
            )}

            {/* Action selector flow */}
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3.5">
                <h3 className="text-sm font-bold text-slate-800">
                  ¿Qué acción vas a tomar ahora?
                </h3>
                <span className="text-xs text-slate-400">
                  Tiempos parametrizados por el Administrador
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <button
                  disabled={busy || currentType === 'pausa_activa'}
                  onClick={() => handleChangeState('pausa_activa', 'Pausa Activa iniciada', 'videos')}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 ${
                    currentType === 'pausa_activa'
                      ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-500/20'
                      : 'border-slate-200 hover:border-teal-400 hover:bg-teal-50/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
                    <HeartPulse className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-3">Pausa Activa</div>
                  <div className="text-xs text-teal-700 font-semibold mt-0.5 font-mono-num">
                    {settings.pausa_activa_min} min
                  </div>
                </button>

                <button
                  disabled={busy || currentType === 'bano'}
                  onClick={() => handleChangeState('bano', 'Ida al baño')}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 ${
                    currentType === 'bano'
                      ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-500/20'
                      : 'border-slate-200 hover:border-sky-400 hover:bg-sky-50/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-3">Ir al Baño</div>
                  <div className="text-xs text-sky-700 font-semibold mt-0.5 font-mono-num">
                    {settings.bano_min} min
                  </div>
                </button>

                <button
                  disabled={busy || currentType === 'almuerzo'}
                  onClick={() => handleChangeState('almuerzo', 'Hora de almuerzo')}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 ${
                    currentType === 'almuerzo'
                      ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/20'
                      : 'border-slate-200 hover:border-amber-400 hover:bg-amber-50/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Utensils className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-3">Almuerzo</div>
                  <div className="text-xs text-amber-700 font-semibold mt-0.5 font-mono-num">
                    {settings.almuerzo_min} min
                  </div>
                </button>

                <button
                  disabled={busy || currentType === 'break'}
                  onClick={() => handleChangeState('break', 'Break de descanso')}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 ${
                    currentType === 'break'
                      ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-500/20'
                      : 'border-slate-200 hover:border-violet-400 hover:bg-violet-50/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
                    <Coffee className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-3">Tomar Break</div>
                  <div className="text-xs text-violet-700 font-semibold mt-0.5 font-mono-num">
                    {settings.break_min} min
                  </div>
                </button>

                <button
                  disabled={busy || currentType === 'falla'}
                  onClick={() => setShowIssueModal(true)}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 col-span-2 sm:col-span-1 ${
                    currentType === 'falla'
                      ? 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/20'
                      : 'border-slate-200 hover:border-rose-400 hover:bg-rose-50/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-3">Reportar Falla</div>
                  <div className="text-xs text-rose-700 font-semibold mt-0.5">
                    Alerta inmediata
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* WELLNESS HUB: automatically prominent during Pausa Activa, or expandable anytime */}
        {isInPausaActiva || showWellnessBrowse ? (
          <div className="space-y-2">
            {!isInPausaActiva && (
              <div className="flex justify-end">
                <button
                  onClick={() => setShowWellnessBrowse(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Ocultar vista previa de módulos
                </button>
              </div>
            )}
            <WellnessHub
              settings={settings}
              videos={videos}
              isActiveBreakNow={Boolean(isInPausaActiva)}
              hydrationGlasses={session?.hydration_glasses || 0}
              onHydrationChange={(next) =>
                setSession((s) => (s ? { ...s, hydration_glasses: next } : s))
              }
            />
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-sm text-slate-900">
                Catálogo de Actividades de Pausa Activa
              </h4>
              <p className="text-xs text-slate-500">
                Videos guiados, Inglés con audio, Regla 20-20-20, Respiración, Movilidad y Gimnasia
                Cerebral listos para tu próxima pausa.
              </p>
            </div>
            <button
              onClick={() => setShowWellnessBrowse(true)}
              className="shrink-0 px-4 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold transition cursor-pointer"
            >
              Explorar módulos
            </button>
          </div>
        )}

        {/* Bottom 2 columns: Scheduled Breaks + Personal Daily Timeline */}
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-teal-600" />
                Horarios Agendados de Pausa Activa
              </h4>
              <span className="text-[11px] font-semibold text-slate-400">Con sonido</span>
            </div>
            {schedules.length === 0 ? (
              <p className="text-xs text-slate-500">
                El Administrador aún no ha programado horarios fijos.
              </p>
            ) : (
              <div className="space-y-2.5">
                {schedules.map((sc) => (
                  <div
                    key={sc.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-xs sm:text-sm text-slate-900">{sc.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{sc.message}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-extrabold text-teal-700">
                        {sc.time_hhmm}
                      </div>
                      <div className="text-[11px] text-slate-400">{sc.duration_min} min</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 space-y-3.5">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Tu Historial de Hoy
            </h4>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Aún no hay registros hoy. Presiona "Iniciar Hora de Trabajo" para comenzar.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                {logs.map((log) => {
                  const st = STATE_META[log.type] || STATE_META.working;
                  return (
                    <div
                      key={log.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${st.dotClass}`} />
                        <div className="truncate">
                          <span className="font-bold text-slate-800">{st.shortLabel}</span>
                          {log.module_used && (
                            <span className="text-teal-700 font-semibold">
                              {' '}
                              · {MODULE_LABELS[log.module_used] || log.module_used}
                            </span>
                          )}
                          {log.detail && (
                            <span className="text-slate-500"> — {log.detail}</span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-2 font-mono-num text-slate-500">
                        <span>{formatShortTime(log.started_at)}</span>
                        {log.ended_at ? (
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold ${
                              log.exceeded
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {formatClockSeconds(log.duration_seconds)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 font-bold">
                            En curso
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Report Issue Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={submitIssue}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-slate-900">Reportar Falla / Incidencia</h4>
                <p className="text-xs text-slate-500">
                  Se notificará al panel del Administrador en tiempo real.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">Tipo de falla</label>
              <div className="grid gap-1.5">
                {ISSUE_PRESETS.map((preset) => (
                  <label
                    key={preset}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                      issueCategory === preset
                        ? 'border-rose-400 bg-rose-50 text-rose-900'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="issue"
                      checked={issueCategory === preset}
                      onChange={() => setIssueCategory(preset)}
                      className="accent-rose-600"
                    />
                    {preset}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700">Detalle adicional (opcional)</label>
              <textarea
                rows={2}
                value={issueNote}
                onChange={(e) => setIssueNote(e.target.value)}
                placeholder="Ej. Reiniciando el router, estimado 10 minutos..."
                className="mt-1 w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Registrar Falla
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sound + Popup Active Break Alert Modal */}
      <BreakAlertModal
        alert={activeAlert}
        onStartBreak={() => {
          if (session) {
            handleChangeState('pausa_activa', activeAlert?.title || 'Pausa Activa agendada', 'videos');
          } else {
            setActiveAlert(null);
            setShowWellnessBrowse(true);
          }
        }}
        onSnooze={handleSnooze}
        onDismiss={() => setActiveAlert(null)}
      />
    </div>
  );
};
