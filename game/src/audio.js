// VOID MINER — sound effects, synthesized with WebAudio oscillators.
//
// No audio files exist in the game: every effect is a short oscillator
// envelope built at call time. The AudioContext is created lazily on the
// first user gesture (browsers block audio before one), so calling any
// effect before that is a silent no-op. M toggles mute.

export function createAudio() {
  let context = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return context;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  // One envelope: an oscillator that slides from fromHz to toHz while its
  // gain falls to silence over `seconds`. Type picks the timbre.
  function blip({ type = 'sine', fromHz = 440, toHz = 440, seconds = 0.12, gain = 0.5, delay = 0 }) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), start + seconds);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  // A noise burst for explosions: a buffer of white noise through a
  // low-pass filter that closes as the burst decays.
  function noiseBurst(seconds = 0.3, gain = 0.6) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !master) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + seconds);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start();
  }

  return {
    // Call from any user-gesture handler so later effects are audible.
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get isMuted() {
      return muted;
    },
    shoot() {
      blip({ type: 'square', fromHz: 880, toHz: 220, seconds: 0.09, gain: 0.22 });
    },
    explosion(big = false) {
      noiseBurst(big ? 0.45 : 0.25, big ? 0.7 : 0.45);
      blip({ type: 'triangle', fromHz: big ? 160 : 220, toHz: 40, seconds: big ? 0.4 : 0.25, gain: 0.4 });
    },
    pickup(comboStep = 1) {
      // The pickup chirp climbs with the combo: the chain is audible.
      const base = 520 + comboStep * 90;
      blip({ type: 'sine', fromHz: base, toHz: base * 1.6, seconds: 0.12, gain: 0.4 });
      blip({ type: 'sine', fromHz: base * 2, toHz: base * 2.4, seconds: 0.1, gain: 0.2, delay: 0.06 });
    },
    nearMiss() {
      blip({ type: 'sine', fromHz: 1200, toHz: 1800, seconds: 0.1, gain: 0.25 });
    },
    hit() {
      noiseBurst(0.35, 0.7);
      blip({ type: 'sawtooth', fromHz: 220, toHz: 55, seconds: 0.35, gain: 0.5 });
    },
    shield() {
      blip({ type: 'sine', fromHz: 330, toHz: 660, seconds: 0.18, gain: 0.35 });
      blip({ type: 'sine', fromHz: 660, toHz: 990, seconds: 0.18, gain: 0.3, delay: 0.12 });
    },
    waveClear() {
      [523, 659, 784, 1047].forEach((hz, i) => {
        blip({ type: 'triangle', fromHz: hz, toHz: hz, seconds: 0.16, gain: 0.3, delay: i * 0.09 });
      });
    },
    gameOver() {
      [392, 311, 233, 175].forEach((hz, i) => {
        blip({ type: 'triangle', fromHz: hz, toHz: hz * 0.94, seconds: 0.3, gain: 0.35, delay: i * 0.18 });
      });
    },
  };
}
