import React, { useState } from 'react';
import {
  Activity,
  Brain,
  Droplets,
  Eye,
  Film,
  Languages,
  Wind,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Settings, VideoItem, WellnessModuleId } from '../../types';
import { VideosModule } from './VideosModule';
import { EnglishModule } from './EnglishModule';
import { BreathingModule, MobilityModule, VisualRestModule } from './BreathingVisualMobility';
import { BrainGymModule, ErgonomicsModule } from './BrainGymErgonomics';

interface Props {
  settings: Settings;
  videos: VideoItem[];
  isActiveBreakNow: boolean;
  hydrationGlasses: number;
  onHydrationChange: (n: number) => void;
}

const MODULES: {
  id: WellnessModuleId;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
}[] = [
  {
    id: 'videos',
    label: 'Videos Guiados',
    shortDesc: 'YouTube y descargados',
    icon: Film,
    accent: 'text-rose-600 bg-rose-50 border-rose-200',
  },
  {
    id: 'english',
    label: 'Aprender Inglés',
    shortDesc: 'Audio y mini-quiz',
    icon: Languages,
    accent: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    id: 'mobility',
    label: 'Movilidad',
    shortDesc: 'Estiramiento guiado',
    icon: Activity,
    accent: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'visual',
    label: 'Visión 20-20-20',
    shortDesc: 'Descanso ocular',
    icon: Eye,
    accent: 'text-sky-600 bg-sky-50 border-sky-200',
  },
  {
    id: 'breathing',
    label: 'Respiración',
    shortDesc: 'Mindfulness anti-estrés',
    icon: Wind,
    accent: 'text-teal-600 bg-teal-50 border-teal-200',
  },
  {
    id: 'braingym',
    label: 'Gimnasia Cerebral',
    shortDesc: 'Reto cognitivo 30s',
    icon: Brain,
    accent: 'text-violet-600 bg-violet-50 border-violet-200',
  },
  {
    id: 'ergonomics',
    label: 'Ergonomía y Agua',
    shortDesc: 'Postura e hidratación',
    icon: Droplets,
    accent: 'text-cyan-600 bg-cyan-50 border-cyan-200',
  },
];

export const WellnessHub: React.FC<Props> = ({
  settings,
  videos,
  isActiveBreakNow,
  hydrationGlasses,
  onHydrationChange,
}) => {
  const available = MODULES.filter(
    (m) => !settings.enabled_modules?.length || settings.enabled_modules.includes(m.id)
  );
  const [selected, setSelected] = useState<WellnessModuleId>(available[0]?.id || 'videos');

  async function selectModule(id: WellnessModuleId, detail?: string) {
    setSelected(id);
    if (isActiveBreakNow) {
      try {
        await apiFetch('/api/work/module', {
          method: 'POST',
          body: JSON.stringify({ module_used: id, detail: detail || '' }),
        });
      } catch {
        // non-blocking
      }
    }
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-teal-50/70 via-white to-emerald-50/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">
              Centro de Actividades · Pausas Activas y Desconexión
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Elige el módulo que deseas realizar para desconectarte saludablemente de tu área de
              trabajo.
            </p>
          </div>
          {isActiveBreakNow && (
            <span className="self-start sm:self-center inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-teal-600 text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-ping" />
              Registrando actividad en Pausa Activa
            </span>
          )}
        </div>

        {/* Module picker pills */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
          {available.map((m) => {
            const Icon = m.icon;
            const active = selected === m.id;
            return (
              <button
                key={m.id}
                onClick={() => selectModule(m.id)}
                className={`p-3 rounded-2xl border text-left transition flex flex-col gap-1.5 cursor-pointer ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white shadow-md shadow-teal-600/20'
                    : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-teal-100' : 'text-teal-600'}`} />
                <div className="text-xs font-bold leading-tight">{m.label}</div>
                <div className={`text-[10px] leading-tight ${active ? 'text-teal-100' : 'text-slate-400'}`}>
                  {m.shortDesc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {selected === 'videos' && (
          <VideosModule
            videos={videos}
            onSelectVideo={(v) => selectModule('videos', v.title)}
          />
        )}
        {selected === 'english' && <EnglishModule />}
        {selected === 'mobility' && <MobilityModule />}
        {selected === 'visual' && <VisualRestModule />}
        {selected === 'breathing' && <BreathingModule />}
        {selected === 'braingym' && <BrainGymModule />}
        {selected === 'ergonomics' && (
          <ErgonomicsModule
            hydrationGlasses={hydrationGlasses}
            onHydrationChange={onHydrationChange}
          />
        )}
      </div>
    </div>
  );
};
