const STORAGE_KEY = 'renvora_notif_sound';
let sharedAudioCtx = null;
let lastPlayedAt = 0;
let unlockBound = false;

export const isSoundEnabled = () => {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === null ? true : val !== 'false';
  } catch {
    return true;
  }
};

export const setSoundEnabled = (enabled) => {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
};

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
};

export const unlockNotificationSound = () => {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
};

export const playNotificationBeep = (kind = 'notification', { force = false } = {}) => {
  if (!force && !isSoundEnabled()) return;

  const nowMs = Date.now();
  if (!force && nowMs - lastPlayedAt < 400) return;
  lastPlayedAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  const playTones = () => {
    const start = ctx.currentTime;
    const notes =
      kind === 'message'
        ? [
            { freq: 660, offset: 0, dur: 0.08, gain: 0.12 },
            { freq: 880, offset: 0.09, dur: 0.1, gain: 0.1 },
          ]
        : [
            { freq: 880, offset: 0, dur: 0.09, gain: 0.14 },
            { freq: 1175, offset: 0.11, dur: 0.14, gain: 0.12 },
          ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, start + note.offset);

      gainNode.gain.setValueAtTime(0.0001, start + note.offset);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, start + note.offset + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.dur);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(start + note.offset);
      osc.stop(start + note.offset + note.dur + 0.02);
    }
  };

  try {
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(playTones)
        .catch(() => {});
    } else {
      playTones();
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
};
