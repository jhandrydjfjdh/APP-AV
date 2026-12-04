// Synthesized pleasant notification sounds via Web Audio API (no external mp3 required)

let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume = 0.16,
  type: OscillatorType = 'sine'
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

/** Uplifting 4-note harmonic chime for "¡Es hora de tu Pausa Activa!" */
export function playBreakAlertChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  // C5 - E5 - G5 - C6 ascending gentle bell
  playTone(ctx, 523.25, 0.0, 0.35, 0.18, 'triangle');
  playTone(ctx, 659.25, 0.18, 0.35, 0.18, 'triangle');
  playTone(ctx, 783.99, 0.36, 0.4, 0.18, 'triangle');
  playTone(ctx, 1046.5, 0.54, 0.65, 0.2, 'sine');
  // Repeat softly after 1s
  playTone(ctx, 783.99, 1.35, 0.3, 0.14, 'sine');
  playTone(ctx, 1046.5, 1.55, 0.55, 0.16, 'sine');
}

/** Gentle chime when a break or exercise step completes */
export function playSoftCompleteChime() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, 587.33, 0.0, 0.28, 0.14, 'sine');
  playTone(ctx, 880.0, 0.18, 0.45, 0.16, 'sine');
}

/** Warning double-beep when parameterized time is exceeded */
export function playOvertimeBeep() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, 440, 0.0, 0.18, 0.15, 'square');
  playTone(ctx, 440, 0.24, 0.18, 0.15, 'square');
}

/** Request and send native browser desktop notification if available */
export function requestNotificationPermission() {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

export function showBrowserNotification(title: string, body: string) {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore in restricted environments
    }
  }
}
