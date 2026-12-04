import React from 'react';
import { BellRing, Clock, Play, Volume2, X } from 'lucide-react';
import { playBreakAlertChime } from '../lib/sound';
import type { BreakAlertPayload } from '../types';

interface Props {
  alert: BreakAlertPayload | null;
  onStartBreak: () => void;
  onSnooze: () => void;
  onDismiss: () => void;
}

export const BreakAlertModal: React.FC<Props> = ({
  alert,
  onStartBreak,
  onSnooze,
  onDismiss,
}) => {
  if (!alert) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-teal-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-gradient-to-r from-teal-600 to-emerald-600 p-6 text-white relative">
          <button
            onClick={onDismiss}
            className="absolute right-4 top-4 p-1.5 rounded-full bg-white/15 hover:bg-white/25 transition cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center animate-pulse-ring mb-4">
            <BellRing className="w-7 h-7 text-white" />
          </div>
          <h3 className="text-xl font-extrabold tracking-tight">{alert.title}</h3>
          <p className="text-teal-50 text-sm mt-1.5 leading-relaxed">{alert.message}</p>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between bg-teal-50 border border-teal-100 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2.5 text-teal-800">
              <Clock className="w-5 h-5 text-teal-600" />
              <span className="text-sm font-semibold">Tiempo parametrizado</span>
            </div>
            <span className="font-mono-num text-sm font-bold text-teal-700 bg-white px-3 py-1 rounded-lg border border-teal-200">
              {alert.duration_min} min
            </span>
          </div>

          <div className="text-xs text-slate-600 leading-relaxed">
            Podrás elegir entre <strong>videos guiados</strong>,{' '}
            <strong>micro-lecciones de inglés</strong>, <strong>descanso visual 20-20-20</strong>,{' '}
            <strong>respiración anti-estrés</strong>, <strong>movilidad paso a paso</strong> o{' '}
            <strong>gimnasia cerebral</strong>.
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              onClick={onStartBreak}
              className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-teal-600/20 transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar Pausa Activa Ahora
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={onSnooze}
                className="py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer"
              >
                Posponer 5 min
              </button>
              <button
                onClick={() => playBreakAlertChime()}
                className="py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-teal-600" />
                Repetir sonido
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
