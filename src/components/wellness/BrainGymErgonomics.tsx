import React, { useEffect, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Droplets,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

// ==================== BRAIN GYM: STROOP FOCUS CHALLENGE ====================
const COLORS = [
  { name: 'ROJO', hex: '#e11d48', btnClass: 'bg-rose-600 hover:bg-rose-700' },
  { name: 'AZUL', hex: '#2563eb', btnClass: 'bg-blue-600 hover:bg-blue-700' },
  { name: 'VERDE', hex: '#059669', btnClass: 'bg-emerald-600 hover:bg-emerald-700' },
  { name: 'ÁMBAR', hex: '#d97706', btnClass: 'bg-amber-500 hover:bg-amber-600' },
];

function randomStroop() {
  const wordIdx = Math.floor(Math.random() * COLORS.length);
  let inkIdx = Math.floor(Math.random() * COLORS.length);
  if (Math.random() > 0.25 && inkIdx === wordIdx) {
    inkIdx = (inkIdx + 1) % COLORS.length;
  }
  return { wordIdx, inkIdx };
}

export const BrainGymModule: React.FC = () => {
  const [playing, setPlaying] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [best, setBest] = useState(0);
  const [round, setRound] = useState(() => randomStroop());

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setTimeLeft((s) => {
        if (s <= 1) {
          setPlaying(false);
          setBest((b) => Math.max(b, score));
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [playing, score]);

  function startGame() {
    setScore(0);
    setMistakes(0);
    setTimeLeft(30);
    setRound(randomStroop());
    setPlaying(true);
  }

  function pick(idx: number) {
    if (!playing) return;
    if (idx === round.inkIdx) {
      setScore((s) => {
        const next = s + 1;
        setBest((b) => Math.max(b, next));
        return next;
      });
    } else {
      setMistakes((m) => m + 1);
    }
    setRound(randomStroop());
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
          <Brain className="w-5 h-5" />
        </div>
        <div>
          <h4 className="font-bold text-slate-900">Gimnasia Cerebral · Reto Stroop (30 seg)</h4>
          <p className="text-xs text-slate-500">
            Haz clic en el <strong>COLOR DE LA TINTA</strong>, ignorando lo que dice la palabra.
            Reactiva tu atención ejecutiva sin redes sociales.
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 text-center space-y-6">
        <div className="flex items-center justify-center gap-6 text-xs font-semibold">
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700">
            Tiempo: <strong className="font-mono-num text-violet-700">{timeLeft}s</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700">
            Aciertos: <strong className="font-mono-num">{score}</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700">
            Errores: <strong className="font-mono-num">{mistakes}</strong>
          </span>
          {best > 0 && (
            <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-700">
              Récord: <strong className="font-mono-num">{best}</strong>
            </span>
          )}
        </div>

        {!playing && timeLeft === 0 ? (
          <div className="py-4 space-y-3">
            <Sparkles className="w-10 h-10 text-violet-600 mx-auto" />
            <h5 className="text-xl font-extrabold text-slate-900">
              ¡Mente despejada! Lograste {score} aciertos
            </h5>
            <button
              onClick={startGame}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Jugar otra ronda (30s)
            </button>
          </div>
        ) : !playing ? (
          <div className="py-6 space-y-4">
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Ejemplo: si ves la palabra <strong className="text-blue-600">ROJO</strong> pintada de
              azul, debes presionar <strong>AZUL</strong>.
            </p>
            <button
              onClick={startGame}
              className="px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-sm cursor-pointer"
            >
              Iniciar Reto de 30 Segundos
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="py-4">
              <div
                className="text-5xl sm:text-6xl font-black tracking-wider select-none"
                style={{ color: COLORS[round.inkIdx].hex }}
              >
                {COLORS[round.wordIdx].name}
              </div>
              <p className="text-xs text-slate-400 mt-2">Selecciona el color de la tinta</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl mx-auto">
              {COLORS.map((c, i) => (
                <button
                  key={c.name}
                  onClick={() => pick(i)}
                  className={`${c.btnClass} text-white font-bold py-3 rounded-xl text-sm shadow-sm transition active:scale-95 cursor-pointer`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== ERGONOMICS & HYDRATION MODULE ====================
const ERGO_CHECKS = [
  'Borde superior del monitor a la altura de tus ojos (45–60 cm de distancia)',
  'Pies completamente apoyados en el suelo o reposapiés (rodillas en 90°)',
  'Espalda baja apoyada en el respaldo de la silla y hombros relajados',
  'Codos formando 90° y muñecas en posición neutra sobre teclado/mouse',
  'Sin reflejos directos en la pantalla y buena ventilación en el espacio',
];

interface ErgoProps {
  hydrationGlasses: number;
  onHydrationChange: (nextVal: number) => void;
}

export const ErgonomicsModule: React.FC<ErgoProps> = ({
  hydrationGlasses,
  onHydrationChange,
}) => {
  const [checked, setChecked] = useState<boolean[]>(() => ERGO_CHECKS.map(() => false));
  const [saving, setSaving] = useState(false);

  async function updateWater(delta: number) {
    setSaving(true);
    try {
      const res = await apiFetch<{ hydration_glasses: number }>('/api/work/hydration', {
        method: 'POST',
        body: JSON.stringify({ delta }),
      });
      onHydrationChange(res.hydration_glasses);
    } catch {
      // ignore if no active shift
    } finally {
      setSaving(false);
    }
  }

  const doneCount = checked.filter(Boolean).length;

  return (
    <div className="grid md:grid-cols-12 gap-5">
      <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h4 className="font-bold text-slate-900">Checklist Ergonómico Remoto</h4>
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
            {doneCount}/{ERGO_CHECKS.length} OK
          </span>
        </div>

        <div className="space-y-2.5">
          {ERGO_CHECKS.map((item, i) => (
            <label
              key={i}
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                checked[i]
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50/50 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={checked[i]}
                onChange={() =>
                  setChecked((prev) => prev.map((v, idx) => (idx === i ? !v : v)))
                }
                className="mt-0.5 accent-teal-600 w-4 h-4 rounded"
              />
              <span className="text-xs sm:text-sm leading-snug">{item}</span>
            </label>
          ))}
        </div>

        {doneCount === ERGO_CHECKS.length && (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 p-3 rounded-xl">
            <CheckCircle2 className="w-4 h-4" /> ¡Excelente postura ergonómica verificada!
          </div>
        )}
      </div>

      <div className="md:col-span-5 bg-gradient-to-br from-sky-50 to-cyan-50 border border-sky-200 rounded-2xl p-5 flex flex-col justify-between space-y-5">
        <div>
          <div className="flex items-center gap-2 text-sky-800">
            <Droplets className="w-5 h-5 text-sky-600" />
            <h4 className="font-bold">Hidratación Diaria</h4>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Aprovecha cada pausa activa para beber un vaso de agua. Meta recomendada: 8 vasos al
            día.
          </p>
        </div>

        <div className="text-center py-3">
          <div className="font-mono-num text-5xl font-extrabold text-sky-700">
            {hydrationGlasses}
            <span className="text-lg text-sky-400 font-semibold"> / 8</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">vasos registrados en tu jornada</p>

          <div className="mt-4 h-2.5 bg-white rounded-full overflow-hidden border border-sky-200">
            <div
              className="h-full bg-sky-500 transition-all duration-300"
              style={{ width: `${Math.min(100, (hydrationGlasses / 8) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            disabled={saving || hydrationGlasses <= 0}
            onClick={() => updateWater(-1)}
            className="p-2.5 rounded-xl bg-white border border-sky-200 text-sky-700 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            disabled={saving}
            onClick={() => updateWater(1)}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Sumar 1 vaso de agua
          </button>
        </div>
      </div>
    </div>
  );
};
