import { useEffect, useState } from 'react';

const SOUND_STORAGE_KEY = 'meu-controle-sound-enabled';
const SOUND_EVENT_NAME = 'meu-controle-sound-change';
export const MAX_PODIUM_EVENT = 'meu-controle-max-podium';

const MAX_PODIUM_MP3_URL = '/sounds/max-podium.mp3';
let podiumAudio: HTMLAudioElement | null = null;
let podiumMp3Status: 'unknown' | 'ready' | 'unavailable' = 'unknown';
let podiumProbeStarted = false;

function probePodiumMp3Once(): void {
  if (podiumProbeStarted || typeof window === 'undefined' || typeof fetch === 'undefined') return;
  podiumProbeStarted = true;
  void fetch(MAX_PODIUM_MP3_URL, { method: 'HEAD' })
    .then((res) => {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && (ct.startsWith('audio/') || ct.includes('octet-stream'))) {
        if (!podiumAudio) {
          podiumAudio = new Audio(MAX_PODIUM_MP3_URL);
          podiumAudio.preload = 'auto';
          podiumAudio.volume = 0.75;
        }
        podiumMp3Status = 'ready';
      } else {
        podiumMp3Status = 'unavailable';
      }
    })
    .catch(() => {
      podiumMp3Status = 'unavailable';
    });
}

if (typeof window !== 'undefined') {
  window.setTimeout(probePodiumMp3Once, 800);
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx) {
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  try {
    sharedAudioCtx = new Ctx();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export const isEnabled = isSoundEnabled;

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent(SOUND_EVENT_NAME, { detail: enabled }));
  } catch {
    // ignora erro de armazenamento privado
  }
  if (enabled) {
    playTap(true);
  }
}

export function useSoundEnabled(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    const onCustomChange = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setEnabledState(custom.detail);
      } else {
        setEnabledState(isSoundEnabled());
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === SOUND_STORAGE_KEY) {
        setEnabledState(isSoundEnabled());
      }
    };

    window.addEventListener(SOUND_EVENT_NAME, onCustomChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SOUND_EVENT_NAME, onCustomChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (next: boolean) => {
    setEnabledState(next);
    setSoundEnabled(next);
  };

  return [enabled, update];
}

interface ToneOptions {
  freqStart: number;
  freqEnd?: number;
  startTime: number;
  duration: number;
  peakGain: number;
  type?: OscillatorType;
}

function scheduleTone(ctx: AudioContext, opts: ToneOptions): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freqStart, opts.startTime);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.freqEnd),
      opts.startTime + opts.duration
    );
  }

  gain.gain.setValueAtTime(0.0001, opts.startTime);
  gain.gain.linearRampToValueAtTime(opts.peakGain, opts.startTime + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // ignora desconexão redundante
    }
  };

  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.006);
}

/** Clique tátil cristalino e curtíssimo (~28ms) */
export function playTap(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    scheduleTone(ctx, {
      freqStart: 660,
      freqEnd: 330,
      startTime: t,
      duration: 0.028,
      peakGain: 0.026,
      type: 'sine',
    });
  } catch {
    // silencia falhas em ambientes sem áudio
  }
}

/** Acorde ascendente suave de 2 notas (~145ms) ao salvar ou quitar */
export function playSuccess(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    scheduleTone(ctx, {
      freqStart: 523.25, // C5
      startTime: t,
      duration: 0.095,
      peakGain: 0.04,
      type: 'triangle',
    });
    scheduleTone(ctx, {
      freqStart: 659.25, // E5
      startTime: t + 0.055,
      duration: 0.11,
      peakGain: 0.044,
      type: 'sine',
    });
  } catch {
    // silencia falhas
  }
}

/** Arpejo harmônico breve de 3 notas (~320ms) ao atingir meta ou zerar pendências */
export function playCelebration(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    scheduleTone(ctx, {
      freqStart: 523.25, // C5
      startTime: t,
      duration: 0.12,
      peakGain: 0.04,
      type: 'triangle',
    });
    scheduleTone(ctx, {
      freqStart: 659.25, // E5
      startTime: t + 0.07,
      duration: 0.14,
      peakGain: 0.042,
      type: 'sine',
    });
    scheduleTone(ctx, {
      freqStart: 783.99, // G5
      startTime: t + 0.14,
      duration: 0.18,
      peakGain: 0.046,
      type: 'sine',
    });
    scheduleTone(ctx, {
      freqStart: 1046.5, // C6 brilho sutil
      startTime: t + 0.15,
      duration: 0.17,
      peakGain: 0.022,
      type: 'sine',
    });
  } catch {
    // silencia falhas
  }
}

/** Tom descendente macio (~90ms) ao excluir ou acionar "Desfazer" */
export function playUndo(force = false): void {
  if (!force && !isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    scheduleTone(ctx, {
      freqStart: 420,
      freqEnd: 280,
      startTime: t,
      duration: 0.09,
      peakGain: 0.034,
      type: 'triangle',
    });
  } catch {
    // silencia falhas
  }
}

function playSynthesizedMaxPodium(ctx: AudioContext | null): void {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    // 4 notas rítmicas ("TU-TU-TU-TU!") + acorde triunfal de pódio
    const hits = [
      { offset: 0.0, freq: 587.33, bodyFreq: 293.66, duration: 0.085, gain: 0.044 },
      { offset: 0.11, freq: 587.33, bodyFreq: 293.66, duration: 0.085, gain: 0.044 },
      { offset: 0.22, freq: 587.33, bodyFreq: 293.66, duration: 0.085, gain: 0.046 },
      { offset: 0.33, freq: 698.46, bodyFreq: 440.0, duration: 0.125, gain: 0.048 },
    ];

    for (const h of hits) {
      scheduleTone(ctx, {
        freqStart: h.freq,
        startTime: t + h.offset,
        duration: h.duration,
        peakGain: h.gain,
        type: 'triangle',
      });
      scheduleTone(ctx, {
        freqStart: h.bodyFreq,
        startTime: t + h.offset,
        duration: h.duration,
        peakGain: h.gain * 0.55,
        type: 'sine',
      });
    }

    // Lead-in e acorde final de pódio
    scheduleTone(ctx, {
      freqStart: 783.99, // G5
      startTime: t + 0.5,
      duration: 0.11,
      peakGain: 0.04,
      type: 'triangle',
    });

    const chordStart = t + 0.63;
    const chord = [
      { freq: 587.33, peakGain: 0.042, type: 'triangle' as OscillatorType }, // D5
      { freq: 739.99, peakGain: 0.036, type: 'sine' as OscillatorType }, // F#5
      { freq: 880.0, peakGain: 0.038, type: 'sine' as OscillatorType }, // A5
      { freq: 1174.66, peakGain: 0.024, type: 'sine' as OscillatorType }, // D6
    ];

    for (const note of chord) {
      scheduleTone(ctx, {
        freqStart: note.freq,
        startTime: chordStart,
        duration: 0.36,
        peakGain: note.peakGain,
        type: note.type,
      });
    }
  } catch {
    // silencia falhas
  }
}

/**
 * Easter egg de pódio do Max ("TU TU TU TU... PÓDIO DO MAX!").
 * Tenta reproduzir `/sounds/max-podium.mp3` e cai silenciosamente na fanfarra
 * sintetizada via Web Audio API se o arquivo não existir ou falhar.
 */
export function playMaxPodium(options?: { showBanner?: boolean }): void {
  if (typeof window !== 'undefined' && options?.showBanner !== false) {
    window.dispatchEvent(new CustomEvent(MAX_PODIUM_EVENT));
  }

  if (!isEnabled()) return;

  const ctx = getAudioContext();

  if (podiumMp3Status === 'unavailable') {
    playSynthesizedMaxPodium(ctx);
    return;
  }

  try {
    if (!podiumAudio) {
      podiumAudio = new Audio(MAX_PODIUM_MP3_URL);
      podiumAudio.preload = 'auto';
    }
    podiumAudio.volume = 0.75;
    try {
      podiumAudio.currentTime = 0;
    } catch {
      // ignora se o buffer ainda não estiver pronto
    }

    const playPromise = podiumAudio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          podiumMp3Status = 'ready';
        })
        .catch(() => {
          podiumMp3Status = 'unavailable';
          podiumAudio = null;
          playSynthesizedMaxPodium(ctx);
        });
    } else {
      podiumMp3Status = 'ready';
    }
  } catch {
    podiumMp3Status = 'unavailable';
    podiumAudio = null;
    playSynthesizedMaxPodium(ctx);
  }
}

export const soundEngine = {
  isEnabled: isSoundEnabled,
  isSoundEnabled,
  setSoundEnabled,
  playTap,
  playSuccess,
  playCelebration,
  playUndo,
  playMaxPodium,
};
