import React, { useState } from 'react';
import {
  Activity,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, setToken } from '../lib/api';
import type { User } from '../types';

interface Props {
  onLogin: (user: User) => void;
}

export const LoginView: React.FC<Props> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setToken(data.token);
      onLogin(data.user);
    } catch (err: any) {
      setError(err.message || 'No se pudo iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError('');
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-emerald-50/40 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid lg:grid-cols-12 bg-white rounded-3xl shadow-xl shadow-slate-200/70 border border-slate-200/80 overflow-hidden">
        {/* Left wellness & ergonomics showcase */}
        <div className="lg:col-span-6 bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-teal-400/10 blur-2xl" />
          <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-400/10 blur-2xl" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2.5 bg-white/10 backdrop-blur px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide text-teal-100 border border-white/15">
              <HeartPulse className="w-4 h-4 text-emerald-300" />
              BIENESTAR EN TRABAJO REMOTO · OMS / OIT
            </div>

            <div className="mt-7 flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center">
                <Activity className="w-7 h-7 text-emerald-300" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">PausaActiva</h1>
                <p className="text-teal-200 text-sm">Desconexión saludable y control de jornada</p>
              </div>
            </div>

            <p className="mt-6 text-teal-100/90 text-sm sm:text-base leading-relaxed">
              Plataforma corporativa diseñada para cuidar la salud física, visual y mental de tu
              equipo remoto mediante pausas activas programadas, movilidad guiada y métricas en
              tiempo real.
            </p>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
                <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">
                  Frecuencia OMS
                </p>
                <p className="text-sm font-semibold mt-1">Cada 2 horas · 5 a 10 min</p>
                <p className="text-xs text-teal-100/80 mt-0.5">
                  Alertas sonoras agendadas por el administrador
                </p>
              </div>
              <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
                <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">
                  Salud Visual y Mental
                </p>
                <p className="text-sm font-semibold mt-1">20-20-20 · Inglés · Videos</p>
                <p className="text-xs text-teal-100/80 mt-0.5">
                  Movilidad, respiración guiada y gimnasia cerebral
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-8 pt-5 border-t border-white/15 flex items-start gap-3 text-xs text-teal-100/85">
            <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
            <span>
              <strong>Acceso privado y controlado:</strong> Las cuentas y contraseñas son creadas,
              modificadas y gestionadas exclusivamente por el Administrador de tu organización.
            </span>
          </div>
        </div>

        {/* Right login form */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Iniciar Sesión</h2>
            <p className="text-sm text-slate-500 mt-1">
              Ingresa las credenciales asignadas por tu Administrador.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Usuario o correo corporativo
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. maria.gomez o admin"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label="Mostrar contraseña"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm shadow-sm shadow-teal-600/20 transition disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Verificando acceso...' : 'Entrar a la Plataforma'}
            </button>
          </form>

          {/* Notice: no self-registration */}
          <div className="mt-6 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            ¿No tienes cuenta o olvidaste tu clave? Solicítala directamente al{' '}
            <strong className="text-slate-800">Administrador</strong>, quien puede crear tu acceso,
            validar tu clave anterior o enviarte nuevas credenciales.
          </div>

          {/* Quick demo access helper */}
          <div className="mt-5 pt-5 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              Accesos rápidos de demostración
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo('admin', 'Admin2026!')}
                className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/40 transition cursor-pointer"
              >
                <div className="text-xs font-bold text-slate-800">Administrador</div>
                <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                  admin / Admin2026!
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('maria.gomez', 'Usuario2026!')}
                className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/40 transition cursor-pointer"
              >
                <div className="text-xs font-bold text-slate-800">Colaborador (María)</div>
                <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                  maria.gomez / Usuario2026!
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
