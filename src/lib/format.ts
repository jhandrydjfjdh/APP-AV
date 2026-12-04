import type { ActivityType, WellnessModuleId } from '../types';

export function formatClockSeconds(totalSeconds: number): string {
  const neg = totalSeconds < 0;
  const s = Math.abs(Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const core = hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  return neg ? `+${core}` : core;
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('es-CO', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m?.[1]) return m[1];
  }
  return null;
}

export const STATE_META: Record<
  ActivityType | 'finished' | 'offline',
  { label: string; shortLabel: string; badgeClass: string; dotClass: string; colorHex: string }
> = {
  working: {
    label: 'En Trabajo Activo',
    shortLabel: 'Trabajando',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    colorHex: '#10b981',
  },
  pausa_activa: {
    label: 'En Pausa Activa',
    shortLabel: 'Pausa Activa',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-500',
    colorHex: '#0d9488',
  },
  bano: {
    label: 'Ida al Baño',
    shortLabel: 'Baño',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
    colorHex: '#0284c7',
  },
  almuerzo: {
    label: 'Hora de Almuerzo',
    shortLabel: 'Almuerzo',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
    colorHex: '#d97706',
  },
  break: {
    label: 'En Break',
    shortLabel: 'Break',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500',
    colorHex: '#7c3aed',
  },
  falla: {
    label: 'Reportando Falla',
    shortLabel: 'Falla Técnica',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    colorHex: '#e11d48',
  },
  finished: {
    label: 'Jornada Finalizada',
    shortLabel: 'Finalizado',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
    colorHex: '#64748b',
  },
  offline: {
    label: 'Sin Conexión Hoy',
    shortLabel: 'Desconectado',
    badgeClass: 'bg-slate-50 text-slate-500 border-slate-200',
    dotClass: 'bg-slate-300',
    colorHex: '#94a3b8',
  },
};

export const MODULE_LABELS: Record<WellnessModuleId | string, string> = {
  videos: 'Videos de Pausas Activas',
  english: 'Micro-lección de Inglés',
  visual: 'Descanso Visual 20-20-20',
  breathing: 'Respiración y Mindfulness',
  mobility: 'Rutina Guiada de Movilidad',
  braingym: 'Gimnasia Cerebral',
  ergonomics: 'Ergonomía e Hidratación',
  general: 'Pausa General',
};

export const VIDEO_CATEGORIES: Record<string, string> = {
  integral: 'Estiramiento Integral',
  cuello_hombros: 'Cuello y Hombros',
  manos_munecas: 'Manos y Muñecas',
  espalda_postura: 'Espalda y Postura',
  piernas_circulacion: 'Piernas y Circulación',
  relajacion: 'Relajación y Mindfulness',
};

export const DAYS_OF_WEEK = [
  { id: 1, short: 'Lun' },
  { id: 2, short: 'Mar' },
  { id: 3, short: 'Mié' },
  { id: 4, short: 'Jue' },
  { id: 5, short: 'Vie' },
  { id: 6, short: 'Sáb' },
  { id: 0, short: 'Dom' },
];
