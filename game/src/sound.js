// Pocket Cup — every sound is synthesised with WebAudio: short oscillator blips
// and filtered noise, no audio files, no network. The context is created lazily
// on the first sound (a user gesture), and every call is guarded, so a browser
// without audio — or a headless screenshot run — simply stays silent.
export function createSound() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx !== null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.4;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx !== null;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !ensure()) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Audio is decoration: a failure here must never break the match.
    }
  }

  function noise(dur, vol, lowpass) {
    if (muted || !ensure()) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = vol || 0.3;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 1200;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
    } catch {
      // See tone(): never let audio break the match.
    }
  }

  return {
    get muted() {
      return muted;
    },
    setMuted(value) {
      muted = !!value;
    },
    // A boot: low thump.
    kick(power) {
      tone(150 + (power || 0) * 60, 0.12, 'sine', 0.5, 55);
      noise(0.06, 0.25, 900);
    },
    pass() {
      tone(420, 0.07, 'triangle', 0.22, 620);
    },
    tackle() {
      noise(0.12, 0.4, 500);
      tone(90, 0.1, 'sine', 0.35, 50);
    },
    save() {
      tone(300, 0.12, 'square', 0.16, 180);
      noise(0.1, 0.3, 1800);
    },
    bounce() {
      tone(180, 0.05, 'sine', 0.12, 120);
    },
    click() {
      tone(660, 0.05, 'triangle', 0.18, 880);
    },
    // Goal: a rising three-note cheer over crowd noise.
    goal() {
      tone(523, 0.16, 'triangle', 0.3);
      setTimeout(() => tone(659, 0.16, 'triangle', 0.3), 110);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.34), 220);
      noise(0.7, 0.22, 2400);
    },
    // One blast for kickoff, two for full time.
    whistle(kind) {
      tone(2350, 0.22, 'square', 0.1);
      if (kind === 'full') {
        setTimeout(() => tone(2350, 0.22, 'square', 0.1), 280);
        setTimeout(() => tone(2350, 0.5, 'square', 0.12), 560);
      }
    },
  };
}
