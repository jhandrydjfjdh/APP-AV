import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  HeartPulse,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch, getToken } from '../../lib/api';
import {
  formatClockSeconds,
  formatShortTime,
  MODULE_LABELS,
  STATE_META,
} from '../../lib/format';
import type { ActivityLog, AdminOverview } from '../../types';

interface Props {
  overview: AdminOverview;
  onRefresh: () => void;
  onTriggerAlert: (targetUserId?: string) => void;
}

const PIE_COLORS = ['#0d9488', '#6366f1', '#0284c7', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

export const AdminOverviewTab: React.FC<Props> = ({
  overview,
  onRefresh,
  onTriggerAlert,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [filterType, setFilterType] = useState('all');
  const [filterUser, setFilterUser] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (filterType !== 'all') params.set('type', filterType);
    if (filterUser !== 'all') params.set('userId', filterUser);
    if (filterDate) params.set('date', filterDate);
    apiFetch<{ logs: ActivityLog[] }>(`/api/admin/logs?${params.toString()}`)
      .then((res) => setLogs(res.logs || []))
      .catch(() => {});
  }, [filterType, filterUser, filterDate, overview.serverTime]);

  async function resolveIssue(id: number) {
    setResolvingId(id);
    try {
      await apiFetch(`/api/admin/issues/${id}/resolve`, { method: 'POST' });
      onRefresh();
    } finally {
      setResolvingId(null);
    }
  }

  function handleExportCsv() {
    const token = getToken();
    const qs = new URLSearchParams();
    if (filterDate) qs.set('date', filterDate);
    if (token) qs.set('token', token);
    window.open(`/api/admin/logs/export?${qs.toString()}`, '_blank');
  }

  const { kpis, liveTeam, activeIssues, dailyMetrics, breakdown, moduleUsage } = overview;

  const breakdownChartData = breakdown.map((b) => ({
    name: STATE_META[b.type]?.shortLabel || b.type,
    minutos: b.minutes,
    color: STATE_META[b.type]?.colorHex || '#0d9488',
  }));

  const moduleChartData = moduleUsage.map((m) => ({
    name: MODULE_LABELS[m.module] || m.module,
    usos: m.count,
  }));

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Conectados Ahora</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-mono-num text-2xl font-extrabold text-slate-900 mt-2">
            {kpis.connectedNow}
            <span className="text-sm text-slate-400 font-semibold"> / {kpis.totalEmployees}</span>
          </div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-1">
            {kpis.connectedToday} conectados hoy
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>En Pausa Activa</span>
            <HeartPulse className="w-4 h-4 text-teal-600" />
          </div>
          <div className="font-mono-num text-2xl font-extrabold text-teal-700 mt-2">
            {kpis.inPausaNow}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {kpis.totalPausasToday} pausas tomadas hoy
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cumplimiento Hoy</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="font-mono-num text-2xl font-extrabold text-indigo-700 mt-2">
            {kpis.complianceRate}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Meta OMS: 2 pausas/persona</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Excesos Activos</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div
            className={`font-mono-num text-2xl font-extrabold mt-2 ${
              kpis.overtimeAlertsNow > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {kpis.overtimeAlertsNow}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Sobre tiempo parametrizado</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Fallas Abiertas</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div
            className={`font-mono-num text-2xl font-extrabold mt-2 ${
              kpis.activeIssuesCount > 0 ? 'text-rose-600' : 'text-emerald-700'
            }`}
          >
            {kpis.activeIssuesCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Incidencias técnicas</div>
        </div>
      </div>

      {/* Active Issues Banner (if any) */}
      {activeIssues.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-rose-800 font-extrabold text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            Fallas / Incidencias Técnicas Reportadas ({activeIssues.length})
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {activeIssues.map((issue) => (
              <div
                key={issue.id}
                className="bg-white rounded-2xl border border-rose-200 p-4 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {issue.full_name}{' '}
                    <span className="text-xs font-normal text-slate-500">({issue.department})</span>
                  </div>
                  <div className="text-xs text-rose-700 font-semibold mt-1">{issue.detail}</div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Reportada a las {formatShortTime(issue.started_at)}
                  </div>
                </div>
                <button
                  disabled={resolvingId === issue.id}
                  onClick={() => resolveIssue(issue.id)}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Resolver
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Team Monitor */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base">
              Monitor en Vivo · Conexiones y Estados del Equipo
            </h3>
            <p className="text-xs text-slate-500">
              Visualiza quién inició su hora de trabajo, a qué hora se conectó y en qué estado está
              en este momento.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onTriggerAlert('all')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              Enviar Alerta a Todos
            </button>
            <button
              onClick={onRefresh}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              title="Actualizar ahora"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Colaborador</th>
                <th className="py-3 px-4">Hora Conexión</th>
                <th className="py-3 px-4">Estado Actual</th>
                <th className="py-3 px-4">Tiempo en Estado</th>
                <th className="py-3 px-4">Pausas Hoy</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {liveTeam.map((member) => {
                const st = STATE_META[member.currentState] || STATE_META.offline;
                const liveElapsed = member.currentActivity
                  ? Math.max(
                      0,
                      Math.floor(
                        (nowMs - new Date(member.currentActivity.started_at).getTime()) / 1000
                      )
                    )
                  : 0;
                const isOvertime =
                  member.allowedSeconds > 0 && liveElapsed > member.allowedSeconds;

                return (
                  <tr
                    key={member.user.id}
                    className={`hover:bg-slate-50/60 transition ${isOvertime ? 'bg-rose-50/40' : ''}`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{member.user.full_name}</div>
                      <div className="text-xs text-slate-500">
                        @{member.user.username} · {member.user.department}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-xs font-semibold text-slate-700">
                      {member.started_at ? formatShortTime(member.started_at) : 'No conectado'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border ${st.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                          {st.shortLabel}
                        </span>
                        {member.currentActivity?.module_used && (
                          <span className="text-[11px] text-teal-700 font-medium">
                            {MODULE_LABELS[member.currentActivity.module_used] ||
                              member.currentActivity.module_used}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {member.isConnected ? (
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-num text-xs font-bold ${
                              isOvertime ? 'text-rose-600' : 'text-slate-800'
                            }`}
                          >
                            {formatClockSeconds(liveElapsed)}
                          </span>
                          {member.allowedSeconds > 0 && (
                            <span className="text-[11px] text-slate-400">
                              / {Math.round(member.allowedSeconds / 60)}m
                            </span>
                          )}
                          {isOvertime && (
                            <span className="text-[10px] font-extrabold bg-rose-600 text-white px-1.5 py-0.5 rounded">
                              EXCEDIDO
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono-num text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-lg">
                        {member.todayPausasCount} pausas
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        disabled={!member.isConnected}
                        onClick={() => onTriggerAlert(String(member.user.id))}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <BellRing className="w-3 h-3" />
                        Avisar Pausa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5">
          <h4 className="font-bold text-sm text-slate-900">
            Actividad y Pausas Activas (Últimos 7 días)
          </h4>
          <p className="text-xs text-slate-500 mb-4">
            Comparativo diario de colaboradores conectados vs pausas activas realizadas.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyMetrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="conectados" name="Conectados" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="pausas" name="Pausas Activas" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <h4 className="font-bold text-sm text-slate-900">Módulos de Pausa Más Usados</h4>
            <p className="text-xs text-slate-500 mb-2">
              Preferencias de desconexión del equipo (últimos 7 días).
            </p>
          </div>
          {moduleChartData.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Aún no hay datos de módulos registrados.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={moduleChartData}
                    dataKey="usos"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {moduleChartData.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex flex-wrap gap-2 mt-2">
            {moduleChartData.map((m, idx) => (
              <span
                key={m.name}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                />
                {m.name} ({m.usos})
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Distribution of Minutes by Category */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5">
        <h4 className="font-bold text-sm text-slate-900 mb-3">
          Distribución de Tiempo Registrado por Categoría (Minutos · 7 días)
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {breakdownChartData.map((b) => (
            <div
              key={b.name}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between"
            >
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: b.color }}
                />
                <span className="text-xs font-bold text-slate-700">{b.name}</span>
              </div>
              <div className="font-mono-num text-xl font-extrabold text-slate-900 mt-2">
                {b.minutos} <span className="text-xs font-normal text-slate-500">min</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed Filterable Audit Log + CSV Export */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="font-bold text-sm text-slate-900">
              Bitácora Detallada de Jornadas y Pausas
            </h4>
            <p className="text-xs text-slate-500">Filtra por colaborador, tipo o fecha y exporta a Excel/CSV.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">Todos los usuarios</option>
              {liveTeam.map((m) => (
                <option key={m.user.id} value={m.user.id}>
                  {m.user.full_name}
                </option>
              ))}
            </select>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">Todos los estados</option>
              <option value="pausa_activa">Pausa Activa</option>
              <option value="almuerzo">Almuerzo</option>
              <option value="bano">Baño</option>
              <option value="break">Break</option>
              <option value="falla">Falla</option>
              <option value="working">Trabajo</option>
            </select>

            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            />

            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="py-2.5 px-4">Fecha</th>
                <th className="py-2.5 px-4">Colaborador</th>
                <th className="py-2.5 px-4">Estado</th>
                <th className="py-2.5 px-4">Módulo / Detalle</th>
                <th className="py-2.5 px-4">Inicio</th>
                <th className="py-2.5 px-4">Duración</th>
                <th className="py-2.5 px-4">Estado Tiempo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => {
                const st = STATE_META[l.type] || STATE_META.working;
                return (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono-num text-slate-500">{l.work_date}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{l.full_name}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full border font-bold text-[11px] ${st.badgeClass}`}
                      >
                        {st.shortLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">
                      {l.module_used ? `[${MODULE_LABELS[l.module_used] || l.module_used}] ` : ''}
                      {l.detail || '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono-num text-slate-600">
                      {formatShortTime(l.started_at)}
                    </td>
                    <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-800">
                      {l.ended_at ? formatClockSeconds(l.duration_seconds) : 'En curso'}
                    </td>
                    <td className="py-2.5 px-4">
                      {l.exceeded ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                          Excedido
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          En tiempo
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
