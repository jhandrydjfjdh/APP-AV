import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Wind,
} from 'lucide-react';
import { playSoftCompleteChime } from '../../lib/sound';

// ==================== 1. VISUAL 20-20-20 MODULE ====================
const VISUAL_STEPS = [
  {
    title: 'Regla 20-20-20 · Enfoque Lejano',
    seconds: 20,
    instruction:
      'Aparta la vista del monitor. Mira por una ventana o hacia un objeto a mínimo 6 metros (20 pies) de distancia. Relaja la mandíbula.',
  },
  {
    title: 'Parpadeo Consciente (Lubricación)',
    seconds: 15,
    instruction:
      'Cierra los ojos suavemente 2 segundos y ábrelos despacio. Repite lentamente para restaurar la película lagrimal.',
  },
  {
    title: 'Movilidad Ocular en Ocho (∞)',
    seconds: 20,
    instruction:
      'Sin mover la cabeza, dibuja un ocho acostado imaginario con tu mirada de forma suave y continua.',
  },
  {
    title: 'Palming (Descanso Total en Oscuridad)',
    seconds: 25,
    instruction:
      'Frota tus palmas hasta entibiarlas y colócalas suavemente ahuecadas sobre los ojos cerrados sin presionar. Respira lento.',
  },
];

export const VisualRestModule: React.FC = () => {
  const [stepIdx, setStepIdx] = useState(0);
  const [remaining, setRemaining] = useState(VISUAL_STEPS[0].seconds);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!running || done) return;
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          playSoftCompleteChime();
          if (stepIdx + 1 < VISUAL_STEPS.length) {
            const next = stepIdx + 1;
            setStepIdx(next);
            return VISUAL_STEPS[next].seconds;
          } else {
            setRunning(false);
            setDone(true);
            return 0;
          }
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, done, stepIdx]);

  function reset() {
    setStepIdx(0);
    setRemaining(VISUAL_STEPS[0].seconds);
    setRunning(false);
    setDone(false);
  }

  const current = VISUAL_STEPS[stepIdx];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
          <Eye className="w-5 h-5" />
        </div>
        <div>
          <h4 className="font-bold text-slate-900">Descanso Visual · Regla 20-20-20</h4>
          <p className="text-xs text-slate-500">
            Previene fatiga ocular digital, ojos secos y dolores de cabeza. Escucha el aviso sonoro
            al terminar cada fase.
          </p>
        </div>
      </div>

      {done ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-8 text-center space-y-3">
          <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
          <h5 className="text-lg font-extrabold text-slate-900">¡Rutina visual completada!</h5>
          <p className="text-sm text-slate-600">
            Tus músculos ciliares se han relajado. Evita mirar el celular durante esta pausa.
          </p>
          <button
            onClick={reset}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Repetir rutina
          </button>
        </div>
      ) : (
        <div className="bg-gradient-to-br from-sky-50 to-teal-50 border border-sky-200 rounded-3xl p-6 sm:p-8 text-center space-y-5">
          <div className="flex justify-center gap-1.5">
            {VISUAL_STEPS.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === stepIdx
                    ? 'w-10 bg-sky-600'
                    : i < stepIdx
                      ? 'w-5 bg-emerald-500'
                      : 'w-5 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-sky-700">
              Paso {stepIdx + 1} de {VISUAL_STEPS.length}
            </span>
            <h5 className="text-xl font-extrabold text-slate-900 mt-1">{current.title}</h5>
            <p className="text-sm text-slate-600 max-w-lg mx-auto mt-2 leading-relaxed">
              {current.instruction}
            </p>
          </div>

          <div className="w-32 h-32 mx-auto rounded-full bg-white border-4 border-sky-500 shadow-inner flex flex-col items-center justify-center">
            <span className="font-mono-num text-4xl font-extrabold text-sky-700">{remaining}</span>
            <span className="text-[11px] font-semibold text-slate-400">segundos</span>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => setRunning((v) => !v)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shadow-sm cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'Pausar' : 'Iniciar Guía Visual'}
            </button>
            <button
              onClick={reset}
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              title="Reiniciar"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== 2. BREATHING / MINDFULNESS MODULE ====================
type BreathMode = 'box' | '478' | 'calm';
const BREATH_MODES: Record<
  BreathMode,
  { name: string; desc: string; phases: { label: string; sec: number; scale: string }[] }
> = {
  box: {
    name: 'Box Breathing (4-4-4-4)',
    desc: 'Equilibra el foco mental y reduce el estrés rápidamente.',
    phases: [
      { label: 'Inhala suave', sec: 4, scale: 'scale-110 bg-teal-500' },
      { label: 'Sostén el aire', sec: 4, scale: 'scale-110 bg-emerald-500' },
      { label: 'Exhala despacio', sec: 4, scale: 'scale-75 bg-sky-500' },
      { label: 'Pausa vacía', sec: 4, scale: 'scale-75 bg-slate-500' },
    ],
  },
  '478': {
    name: 'Relajación Profunda (4-7-8)',
    desc: 'Activa el sistema nervioso parasimpático contra la ansiedad.',
    phases: [
      { label: 'Inhala por la nariz', sec: 4, scale: 'scale-110 bg-teal-500' },
      { label: 'Mantén suavemente', sec: 7, scale: 'scale-110 bg-indigo-500' },
      { label: 'Exhala por la boca', sec: 8, scale: 'scale-75 bg-sky-500' },
    ],
  },
  calm: {
    name: 'Diafragmática OMS (4-6)',
    desc: 'Recomendada para descansos cortos frente al escritorio.',
    phases: [
      { label: 'Inhala inflando abdomen', sec: 4, scale: 'scale-110 bg-emerald-500' },
      { label: 'Exhala soltando hombros', sec: 6, scale: 'scale-75 bg-teal-600' },
    ],
  },
};

export const BreathingModule: React.FC = () => {
  const [mode, setMode] = useState<BreathMode>('box');
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secLeft, setSecLeft] = useState(BREATH_MODES.box.phases[0].sec);
  const [cycles, setCycles] = useState(0);

  const phases = BREATH_MODES[mode].phases;
  const phase = phases[phaseIdx % phases.length];

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecLeft((s) => {
        if (s <= 1) {
          const next = (phaseIdx + 1) % phases.length;
          if (next === 0) {
            setCycles((c) => c + 1);
            playSoftCompleteChime();
          }
          setPhaseIdx(next);
          return phases[next].sec;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, phaseIdx, phases]);

  function changeMode(m: BreathMode) {
    setMode(m);
    setRunning(false);
    setPhaseIdx(0);
    setSecLeft(BREATH_MODES[m].phases[0].sec);
    setCycles(0);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
            <Wind className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900">Respiración Consciente Anti-Estrés</h4>
            <p className="text-xs text-slate-500">{BREATH_MODES[mode].desc}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(BREATH_MODES) as BreathMode[]).map((k) => (
            <button
              key={k}
              onClick={() => changeMode(k)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                mode === k
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {BREATH_MODES[k].name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-slate-900 text-white rounded-3xl p-8 flex flex-col items-center justify-center space-y-6">
        <div className="relative w-44 h-44 flex items-center justify-center">
          <div
            className={`w-36 h-36 rounded-full transition-all duration-1000 ease-in-out flex flex-col items-center justify-center shadow-2xl ${
              running ? phase.scale : 'scale-90 bg-teal-600/80'
            }`}
          >
            <span className="font-mono-num text-4xl font-extrabold">{secLeft}</span>
            <span className="text-xs font-semibold text-white/90 mt-1 px-2 text-center">
              {running ? phase.label : 'Listo'}
            </span>
          </div>
        </div>

        <div className="text-xs text-slate-300 font-medium">
          Ciclos completados: <strong className="text-teal-300 font-mono-num">{cycles}</strong>{' '}
          (Recomendado: 5 ciclos)
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm cursor-pointer transition"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pausar' : 'Comenzar Respiración'}
          </button>
          <button
            onClick={() => changeMode(mode)}
            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== 3. GUIDED MOBILITY STRETCHING MODULE ====================
const STRETCHES = [
  {
    zone: 'Cuello y Trapecios',
    title: 'Inclinación Cervical Suave',
    seconds: 30,
    steps: [
      'Mantén la espalda recta y los hombros relajados abajo.',
      'Inclina suavemente tu oreja derecha hacia el hombro derecho (15 seg).',
      'Cambia de lado hacia la izquierda (15 seg). Sin forzar ni sentir dolor.',
    ],
  },
  {
    zone: 'Hombros y Pecho',
    title: 'Rotaciones de Hombros hacia Atrás',
    seconds: 30,
    steps: [
      'Ponte de pie o siéntate al borde de la silla.',
      'Haz 10 círculos amplios y lentos con los hombros hacia atrás abriendo el pecho.',
      'Entrelaza las manos detrás de la espalda y estira suavemente.',
    ],
  },
  {
    zone: 'Manos y Muñecas (Túnel Carpiano)',
    title: 'Extensión y Flexión de Muñecas',
    seconds: 35,
    steps: [
      'Extiende el brazo derecho al frente con la palma hacia arriba.',
      'Con la mano izquierda jala suavemente los dedos hacia abajo durante 15 seg.',
      'Repite con la mano izquierda y finaliza girando ambas muñecas en círculos.',
    ],
  },
  {
    zone: 'Espalda y Zona Lumbar',
    title: 'Elongación hacia el Techo y Torsión',
    seconds: 35,
    steps: [
      'Entrelaza los dedos y empuja las palmas hacia el techo inhalando profundo (15 seg).',
      'Baja los brazos y gira suavemente el torso a la derecha e izquierda apoyado en la silla.',
    ],
  },
  {
    zone: 'Piernas y Circulación',
    title: 'Activación Venosa de Pie',
    seconds: 40,
    steps: [
      'Ponte de pie junto a tu escritorio.',
      'Realiza 12 elevaciones lentas sobre las puntas de los pies (pantorrillas).',
      'Camina 20 segundos por la habitación y bebe un vaso de agua.',
    ],
  },
];

export const MobilityModule: React.FC = () => {
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(STRETCHES[0].seconds);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!running || completed) return;
    const t = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          playSoftCompleteChime();
          if (idx + 1 < STRETCHES.length) {
            const next = idx + 1;
            setIdx(next);
            return STRETCHES[next].seconds;
          } else {
            setRunning(false);
            setCompleted(true);
            return 0;
          }
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, completed, idx]);

  function selectExercise(i: number) {
    setIdx(i);
    setLeft(STRETCHES[i].seconds);
    setCompleted(false);
  }

  const ex = STRETCHES[idx];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <Activity className="w-5 h-5" />
        </div>
        <div>
          <h4 className="font-bold text-slate-900">Rutina Guiada de Movilidad Articular</h4>
          <p className="text-xs text-slate-500">
            Secuencia ergonómica recomendada para teletrabajo (~3 minutos). Si sientes dolor agudo,
            detente.
          </p>
        </div>
      </div>

      {completed ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-8 text-center space-y-3">
          <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
          <h5 className="text-lg font-extrabold text-slate-900">
            ¡Cuerpo activado y circulación reactivada!
          </h5>
          <p className="text-sm text-slate-600">
            Completaste los 5 bloques ergonómicos (cuello, hombros, muñecas, espalda y piernas).
          </p>
          <button
            onClick={() => selectExercise(0)}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
          >
            Reiniciar secuencia
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-12 gap-4">
          <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                {ex.zone}
              </span>
              <h5 className="text-xl font-extrabold text-slate-900 mt-3">{ex.title}</h5>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                {ex.steps.map((st, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-teal-100 text-teal-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span>{st}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-3xl font-extrabold text-teal-700">{left}s</span>
                <span className="text-xs text-slate-400">restantes</span>
              </div>
              <button
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {running ? 'Pausar' : 'Iniciar Temporizador'}
              </button>
            </div>
          </div>

          <div className="md:col-span-5 space-y-2">
            {STRETCHES.map((item, i) => (
              <button
                key={item.title}
                onClick={() => selectExercise(i)}
                className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                  i === idx
                    ? 'border-teal-500 bg-teal-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-[11px] font-semibold text-teal-700">{item.zone}</div>
                  <div className="text-xs font-bold text-slate-800">{item.title}</div>
                </div>
                <span className="font-mono-num text-xs text-slate-500">{item.seconds}s</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
