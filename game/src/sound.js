// Synthesised sounds, WebAudio only — no audio files, no network.
// Every call is safe before any user gesture (the context just stays shut).
export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch { return null; }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }

  function noise(dur, gain) {
    const c = ensure();
    if (!c || muted) return;
    try {
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(); src.buffer = buf;
      const g = c.createGain(); g.gain.value = gain;
      src.connect(g); g.connect(c.destination); src.start();
    } catch { /* see above */ }
  }

  return {
    unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); },
    setMuted(m) { muted = m; },
    kick() { tone(160, 0.12, 'sine', 0.5, 55); noise(0.05, 0.15); },
    save() { tone(300, 0.08, 'square', 0.12, 180); },
    goal() {
      noise(0.9, 0.25);
      tone(523, 0.18, 'triangle', 0.2);
      setTimeout(() => tone(659, 0.18, 'triangle', 0.2), 140);
      setTimeout(() => tone(784, 0.35, 'triangle', 0.22), 280);
    },
    whistle(long) {
      tone(2350, 0.22, 'square', 0.08);
      setTimeout(() => tone(2350, long ? 0.5 : 0.22, 'square', 0.08), 260);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.08), 800);
    },
  };
}
