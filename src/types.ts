export type Role = 'admin' | 'user';

export type ActivityType =
  | 'working'
  | 'pausa_activa'
  | 'bano'
  | 'almuerzo'
  | 'break'
  | 'falla';

export type WellnessModuleId =
  | 'videos'
  | 'english'
  | 'visual'
  | 'breathing'
  | 'mobility'
  | 'braingym'
  | 'ergonomics';

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  department: string;
  shift_label: string;
  role: Role;
  active: boolean;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
  password_history_count?: number;
  last_dispatch?: { channel: string; created_at: string } | null;
}

export interface Settings {
  company_name: string;
  pausa_activa_min: number;
  almuerzo_min: number;
  bano_min: number;
  break_min: number;
  falla_alert_min: number;
  auto_reminder_interval_min: number;
  visual_20_20_20_enabled: boolean;
  sound_enabled_default: boolean;
  enabled_modules: WellnessModuleId[];
  blob_enabled?: boolean;
}

export interface Schedule {
  id: number;
  title: string;
  time_hhmm: string;
  days: number[];
  target_type: 'all' | 'department' | 'user';
  target_value: string;
  message: string;
  duration_min: number;
  active: boolean;
  created_at: string;
}

export interface WorkSession {
  id: number;
  user_id: number;
  work_date: string;
  started_at: string;
  ended_at: string | null;
  status: 'active' | 'completed';
  hydration_glasses: number;
}

export interface ActivityLog {
  id: number;
  session_id: number;
  user_id: number;
  type: ActivityType;
  module_used: string;
  detail: string;
  started_at: string;
  ended_at: string | null;
  allowed_seconds: number;
  duration_seconds: number;
  exceeded: number;
  resolved: number;
  full_name?: string;
  username?: string;
  department?: string;
  work_date?: string;
}

export interface VideoItem {
  id: number;
  title: string;
  description: string;
  category:
    | 'integral'
    | 'cuello_hombros'
    | 'manos_munecas'
    | 'espalda_postura'
    | 'piernas_circulacion'
    | 'relajacion';
  source_type: 'youtube' | 'local' | 'url';
  url: string;
  duration_min: number;
  created_by: string;
  active: boolean;
  created_at: string;
}

export interface LiveTeamMember {
  user: User;
  isConnected: boolean;
  connectedToday: boolean;
  started_at: string | null;
  ended_at: string | null;
  hydration_glasses: number;
  currentState: ActivityType | 'finished' | 'offline';
  currentActivity: ActivityLog | null;
  elapsedSeconds: number;
  allowedSeconds: number;
  exceeded: boolean;
  todayPausasCount: number;
  todayOvertimeCount: number;
}

export interface AdminOverview {
  kpis: {
    totalEmployees: number;
    connectedNow: number;
    connectedToday: number;
    inPausaNow: number;
    totalPausasToday: number;
    activeIssuesCount: number;
    overtimeAlertsNow: number;
    complianceRate: number;
  };
  liveTeam: LiveTeamMember[];
  activeIssues: ActivityLog[];
  dailyMetrics: {
    date: string;
    fullDate: string;
    conectados: number;
    pausas: number;
    fallas: number;
    excesos: number;
  }[];
  breakdown: { type: ActivityType; minutes: number; count: number }[];
  moduleUsage: { module: string; count: number }[];
  settings: Settings;
  serverTime: string;
}

export interface BreakAlertPayload {
  id: string;
  title: string;
  message: string;
  duration_min: number;
  triggeredBy?: string;
  time?: string;
}
