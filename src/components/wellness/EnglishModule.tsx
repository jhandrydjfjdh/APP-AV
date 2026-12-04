import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Languages,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';

interface Flashcard {
  en: string;
  es: string;
  phonetic: string;
  example: string;
  topic: 'remote' | 'everyday' | 'wellness';
}

const CARDS: Flashcard[] = [
  {
    en: 'Let me share my screen',
    es: 'Déjame compartir mi pantalla',
    phonetic: 'let mi sher mai skrin',
    example: 'Let me share my screen so we can review the dashboard together.',
    topic: 'remote',
  },
  {
    en: 'Could you please mute your microphone?',
    es: '¿Podrías silenciar tu micrófono por favor?',
    phonetic: 'kud yu plis miut yor maikrofoun',
    example: 'There is some background noise—could you please mute your microphone?',
    topic: 'remote',
  },
  {
    en: 'I will follow up by email',
    es: 'Haré seguimiento por correo',
    phonetic: 'ai wil folou ap bai imeil',
    example: 'Thanks for the meeting! I will follow up by email with the summary.',
    topic: 'remote',
  },
  {
    en: 'Take a quick breather',
    es: 'Tomar un respiro rápido',
    phonetic: 'teik a kwik brider',
    example: 'You have been coding for two hours; take a quick breather.',
    topic: 'wellness',
  },
  {
    en: 'Stretch your shoulders',
    es: 'Estira tus hombros',
    phonetic: 'strech yor sholders',
    example: 'Stand up and stretch your shoulders to release tension.',
    topic: 'wellness',
  },
  {
    en: 'Stay hydrated throughout the day',
    es: 'Mantente hidratado durante el día',
    phonetic: 'stei haidreited zruaut de dei',
    example: 'Keep a glass of water nearby to stay hydrated throughout the day.',
    topic: 'wellness',
  },
  {
    en: 'On the same page',
    es: 'Estar alineados / en la misma sintonía',
    phonetic: 'on de seim peich',
    example: 'Let us do a quick check-in to make sure everyone is on the same page.',
    topic: 'remote',
  },
  {
    en: 'Break the ice',
    es: 'Romper el hielo',
    phonetic: 'breik de ais',
    example: 'We started the call with a fun trivia question to break the ice.',
    topic: 'everyday',
  },
  {
    en: 'Make the most of it',
    es: 'Aprovecharlo al máximo',
    phonetic: 'meik de moust ov it',
    example: 'This 10-minute pause is yours—make the most of it!',
    topic: 'everyday',
  },
  {
    en: 'Recharge your batteries',
    es: 'Recargar energías / baterías',
    phonetic: 'richarch yor bateris',
    example: 'Stepping away from the monitor helps you recharge your batteries.',
    topic: 'wellness',
  },
];

const QUIZ = [
  {
    q: '¿Qué significa la expresión "On the same page" en una reunión remota?',
    options: [
      'Leer el mismo libro',
      'Estar alineados y entender lo mismo',
      'Abrir una pestaña nueva',
      'Terminar la llamada',
    ],
    answer: 1,
  },
  {
    q: '¿Cómo dices "Déjame compartir mi pantalla" en inglés?',
    options: [
      'Let me share my screen',
      'Let me look my window',
      'Give me your monitor',
      'I open the glass',
    ],
    answer: 0,
  },
  {
    q: '¿Qué significa "Take a quick breather"?',
    options: [
      'Correr un maratón',
      'Tomar un respiro rápido / pausa',
      'Apagar el computador',
      'Escribir más rápido',
    ],
    answer: 1,
  },
  {
    q: 'Completa: "I will ____ up by email after the call."',
    options: ['go', 'take', 'follow', 'make'],
    answer: 2,
  },
  {
    q: '¿Qué significa "Stay hydrated"?',
    options: [
      'Quédate sentado',
      'Mantente hidratado',
      'Cierra los ojos',
      'Enciende la cámara',
    ],
    answer: 1,
  },
];

export const EnglishModule: React.FC = () => {
  const [tab, setTab] = useState<'cards' | 'quiz'>('cards');
  const [topic, setTopic] = useState<'all' | 'remote' | 'wellness' | 'everyday'>('all');
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Quiz state
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const deck = topic === 'all' ? CARDS : CARDS.filter((c) => c.topic === topic);
  const currentCard = deck[idx % deck.length] || CARDS[0];

  function speakEnglish(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  }

  function handleAnswer(optionIdx: number) {
    if (selected !== null) return;
    setSelected(optionIdx);
    if (optionIdx === QUIZ[qIdx].answer) {
      setScore((s) => s + 1);
    }
  }

  function nextQuestion() {
    if (qIdx + 1 >= QUIZ.length) {
      setFinished(true);
    } else {
      setQIdx((i) => i + 1);
      setSelected(null);
    }
  }

  function resetQuiz() {
    setQIdx(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Languages className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900">Micro-Lección de Inglés (5 min)</h4>
            <p className="text-xs text-slate-500">
              Desconecta tu mente de la tarea actual aprendiendo frases reales con audio nativo.
            </p>
          </div>
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setTab('cards')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === 'cards' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Tarjetas y Audio
          </button>
          <button
            onClick={() => setTab('quiz')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === 'quiz' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Mini-Quiz ({QUIZ.length})
          </button>
        </div>
      </div>

      {tab === 'cards' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'Todas'],
                ['remote', 'Trabajo Remoto'],
                ['wellness', 'Bienestar'],
                ['everyday', 'Expresiones Útiles'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => {
                  setTopic(k);
                  setIdx(0);
                  setFlipped(false);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  topic === k
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            onClick={() => setFlipped((f) => !f)}
            className="bg-gradient-to-br from-indigo-600 to-sky-700 text-white rounded-3xl p-7 sm:p-9 shadow-lg cursor-pointer select-none transition hover:brightness-105"
          >
            <div className="flex items-center justify-between text-xs text-indigo-100">
              <span className="uppercase tracking-wider font-semibold">
                Tarjeta {(idx % deck.length) + 1} de {deck.length}
              </span>
              <span className="bg-white/15 px-2.5 py-1 rounded-full">
                Clic para {flipped ? 'ver inglés' : 'ver traducción'}
              </span>
            </div>

            <div className="my-7 text-center">
              {!flipped ? (
                <>
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    "{currentCard.en}"
                  </p>
                  <p className="text-indigo-200 text-sm mt-2 font-mono-num">
                    /{currentCard.phonetic}/
                  </p>
                </>
              ) : (
                <>
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-amber-200">
                    {currentCard.es}
                  </p>
                  <p className="text-indigo-100 text-sm mt-3 max-w-lg mx-auto">
                    <span className="font-semibold text-white">Ejemplo: </span>
                    {currentCard.example}
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakEnglish(currentCard.en);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                Escuchar frase
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakEnglish(currentCard.example);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Escuchar ejemplo
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              onClick={() => {
                setIdx((i) => (i - 1 + deck.length) % deck.length);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Anterior
            </button>
            <button
              onClick={() => {
                setIdx((i) => (i + 1) % deck.length);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Siguiente <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : finished ? (
        <div className="bg-indigo-50 border border-indigo-200 rounded-3xl p-8 text-center space-y-4">
          <Sparkles className="w-10 h-10 text-indigo-600 mx-auto" />
          <h5 className="text-xl font-extrabold text-slate-900">
            ¡Excelente pausa mental! Puntaje: {score} / {QUIZ.length}
          </h5>
          <p className="text-sm text-slate-600">
            {score >= 4
              ? '¡Dominas el vocabulario remoto en inglés! Tu mente está lista para continuar.'
              : 'Buen intento. Repasa las tarjetas con audio y vuelve a intentarlo.'}
          </p>
          <button
            onClick={resetQuiz}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Reintentar Mini-Quiz
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>
              Pregunta {qIdx + 1} de {QUIZ.length}
            </span>
            <span className="text-indigo-600">Aciertos: {score}</span>
          </div>
          <p className="text-base font-bold text-slate-900">{QUIZ[qIdx].q}</p>
          <div className="grid gap-2.5">
            {QUIZ[qIdx].options.map((opt, i) => {
              const isPicked = selected === i;
              const isCorrect = i === QUIZ[qIdx].answer;
              let cls = 'border-slate-200 bg-slate-50/50 hover:bg-indigo-50/50 hover:border-indigo-300';
              if (selected !== null) {
                if (isCorrect) cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                else if (isPicked) cls = 'border-rose-400 bg-rose-50 text-rose-900';
              }
              return (
                <button
                  key={i}
                  disabled={selected !== null}
                  onClick={() => handleAnswer(i)}
                  className={`p-3.5 rounded-xl border text-left text-sm font-medium flex items-center justify-between transition cursor-pointer ${cls}`}
                >
                  <span>{opt}</span>
                  {selected !== null && isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  {selected !== null && isPicked && !isCorrect && (
                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
          {selected !== null && (
            <div className="flex justify-end pt-2">
              <button
                onClick={nextQuestion}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                {qIdx + 1 >= QUIZ.length ? 'Ver resultado' : 'Siguiente pregunta'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
