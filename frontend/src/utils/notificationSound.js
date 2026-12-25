// Persistent mute/unmute storage key
const STORAGE_KEY = 'renvora_notif_sound';
// Cooldown window so a burst of simultaneous chat messages plays the sound only once
const CHAT_BURST_COOLDOWN_MS = 1500;
const NOTIF_BURST_COOLDOWN_MS = 800;
// Ignore replayed/old messages older than 60 seconds (safety guard against refetches)
const MAX_LIVE_MESSAGE_AGE_MS = 60 * 1000;

let sharedAudioCtx = null;
let fallbackAudio = null;
let fallbackWavUrl = null;
let listenersBound = false;
let audioUnlocked = false;
let lastChatPlayedAt = 0;
let lastNotifPlayedAt = 0;
const playedMessageIds = new Set();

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
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('renvora:sound-changed', { detail: Boolean(enabled) }));
    }
  } catch {
    // Ignore storage quota or private-mode errors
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

// Build a tiny in-memory PCM WAV data URI so sound works without external audio files
const buildBeepWavDataUri = () => {
  if (fallbackWavUrl) return fallbackWavUrl;
  const sampleRate = 22050;
  const durationSec = 0.22;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const freq = t < 0.09 ? 920 : 1180;
    const localT = t < 0.09 ? t : t - 0.09;
    const segDur = t < 0.09 ? 0.09 : 0.13;
    const env = Math.min(1, localT / 0.01) * Math.max(0, 1 - localT / segDur);
    const sample = Math.sin(2 * Math.PI * freq * t) * 0.35 * env;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  fallbackWavUrl = `data:audio/wav;base64,${btoa(binary)}`;
  return fallbackWavUrl;
};

const getFallbackAudio = () => {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!fallbackAudio) {
    fallbackAudio = new Audio(buildBeepWavDataUri());
    fallbackAudio.preload = 'auto';
    fallbackAudio.volume = 0.7;
  }
  return fallbackAudio;
};

const attemptUnlock = async () => {
  if (audioUnlocked && sharedAudioCtx && sharedAudioCtx.state === 'running') {
    return;
  }
  const ctx = getAudioContext();
  if (ctx && ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch {
      // Browser may still block until next direct gesture
    }
  }

  // Prime the HTML5 fallback audio silently on first user interaction
  if (!audioUnlocked) {
    const el = getFallbackAudio();
    if (el) {
      try {
        const prevVol = el.volume;
        el.volume = 0;
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          await playPromise.catch(() => {});
        }
        el.pause();
        el.currentTime = 0;
        el.volume = prevVol;
      } catch {
        // Ignore priming failures
      }
    }
  }

  if (ctx && ctx.state === 'running') {
    audioUnlocked = true;
  }
};

// Keep unlock listeners attached until audio is actually running
export const unlockNotificationSound = () => {
  if (typeof window === 'undefined' || listenersBound) return;
  listenersBound = true;

  const handleInteraction = () => {
    attemptUnlock();
  };

  window.addEventListener('pointerdown', handleInteraction, { capture: true, passive: true });
  window.addEventListener('click', handleInteraction, { capture: true, passive: true });
  window.addEventListener('keydown', handleInteraction, { capture: true, passive: true });
  window.addEventListener('touchstart', handleInteraction, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
  });
};

const playViaWebAudio = (ctx, kind) => {
  const start = ctx.currentTime;
  const notes =
    kind === 'message'
      ? [
          { freq: 920, offset: 0, dur: 0.085, gain: 0.28 },
          { freq: 1180, offset: 0.095, dur: 0.115, gain: 0.24 },
        ]
      : [
          { freq: 880, offset: 0, dur: 0.095, gain: 0.24 },
          { freq: 1175, offset: 0.11, dur: 0.14, gain: 0.22 },
        ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = kind === 'message' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(note.freq, start + note.offset);

    gainNode.gain.setValueAtTime(0.0001, start + note.offset);
    gainNode.gain.exponentialRampToValueAtTime(note.gain, start + note.offset + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.dur);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(start + note.offset);
    osc.stop(start + note.offset + note.dur + 0.02);
  }
};

const playViaFallbackAudio = () => {
  const el = getFallbackAudio();
  if (!el) return false;
  try {
    el.currentTime = 0;
    const p = el.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    return true;
  } catch {
    return false;
  }
};

export const playNotificationBeep = (kind = 'notification', { force = false } = {}) => {
  if (!force && !isSoundEnabled()) return false;

  const nowMs = Date.now();
  if (!force) {
    const last = kind === 'message' ? lastChatPlayedAt : lastNotifPlayedAt;
    const cooldown = kind === 'message' ? CHAT_BURST_COOLDOWN_MS : NOTIF_BURST_COOLDOWN_MS;
    if (nowMs - last < cooldown) return false;
  }

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'running') {
    try {
      playViaWebAudio(ctx, kind);
      if (kind === 'message') lastChatPlayedAt = nowMs;
      else lastNotifPlayedAt = nowMs;
      return true;
    } catch {
      // Fall through to HTML5 audio fallback
    }
  }

  // Try resuming AudioContext and play fallback WAV immediately if possible
  if (ctx && ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        if (force || isSoundEnabled()) {
          playViaWebAudio(ctx, kind);
        }
      })
      .catch(() => {
        playViaFallbackAudio();
      });
    if (kind === 'message') lastChatPlayedAt = nowMs;
    else lastNotifPlayedAt = nowMs;
    return true;
  }

  const ok = playViaFallbackAudio();
  if (ok) {
    if (kind === 'message') lastChatPlayedAt = nowMs;
    else lastNotifPlayedAt = nowMs;
  }
  return ok;
};

// Track played chat message IDs so Navbar and Messages never double-play
export const playChatMessageBeep = (message) => {
  if (!isSoundEnabled() || !message) return false;

  const messageId = typeof message === 'object' ? message._id || message.id : message;
  const createdAt = typeof message === 'object' ? message.createdAt : null;

  // Never play sound for historical/replayed messages
  if (createdAt) {
    const createdMs = new Date(createdAt).getTime();
    if (Number.isFinite(createdMs) && Date.now() - createdMs > MAX_LIVE_MESSAGE_AGE_MS) {
      return false;
    }
  }

  if (messageId !== undefined && messageId !== null) {
    const key = String(messageId);
    if (playedMessageIds.has(key)) return false;
    playedMessageIds.add(key);
    if (playedMessageIds.size > 300) {
      const oldest = playedMessageIds.values().next().value;
      playedMessageIds.delete(oldest);
    }
  }

  return playNotificationBeep('message', { force: false });
};
