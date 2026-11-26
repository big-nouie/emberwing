// Procedural offline Web Audio engine for EmberWing.
// Synthesizes twin-turboprop engine resonance, airspeed wind rush, lake water-scooping spray,
// pressurized retardant drop whoosh, cockpit stall warning horn, and landing/containment chimes.

import { clamp } from './math3d.js';

export function createAudioEngine() {
  let ctx = null;
  let muted = false;
  let started = false;
  let nodes = null;
  let stallBeepTimer = 0;

  function init() {
    if (started) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    started = true;

    const master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.34;
    master.connect(ctx.destination);

    // 1. Twin-turboprop engine oscillators (slightly detuned for realistic twin-prop beat)
    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 240;

    const propL = ctx.createOscillator();
    propL.type = 'sawtooth';
    propL.frequency.value = 72;

    const propR = ctx.createOscillator();
    propR.type = 'triangle';
    propR.frequency.value = 73.6;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 36;

    propL.connect(engFilter);
    propR.connect(engFilter);
    sub.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);

    // 2. Shared 2-second procedural noise buffer for wind, water skim, and retardant drop
    const bufLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.06 * white) / 1.06;
      ch[i] = clamp(white * 0.45 + last * 1.4, -1, 1);
    }

    const makeNoiseLoop = (filterType, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.value = freq;
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(flt);
      flt.connect(g);
      g.connect(master);
      src.start();
      return { flt, g };
    };

    const wind = makeNoiseLoop('bandpass', 520, 0.7);
    const scoop = makeNoiseLoop('bandpass', 1450, 0.9);
    const drop = makeNoiseLoop('lowpass', 780, 0.8);

    propL.start();
    propR.start();
    sub.start();

    nodes = { master, engGain, engFilter, propL, propR, sub, wind, scoop, drop };
  }

  function unlock() {
    if (!started) init();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.22) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(nodes.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function update(flight, events, dt) {
    if (!nodes || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const rpm = clamp(flight.rpm, 0, 1);

    // Engine frequency & harmonic brightness scale smoothly with twin-turboprop RPM
    const baseHz = 44 + rpm * 68;
    nodes.propL.frequency.setTargetAtTime(baseHz, now, 0.06);
    nodes.propR.frequency.setTargetAtTime(baseHz * 1.022, now, 0.06);
    nodes.sub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.06);
    nodes.engFilter.frequency.setTargetAtTime(160 + rpm * 520, now, 0.08);
    nodes.engGain.gain.setTargetAtTime(flight.crashed ? 0 : 0.14 + rpm * 0.18, now, 0.08);

    // Airspeed wind rush
    const speedNorm = clamp(flight.airspeed / 95, 0, 1);
    nodes.wind.flt.frequency.setTargetAtTime(320 + speedNorm * 950, now, 0.08);
    nodes.wind.g.gain.setTargetAtTime(flight.crashed ? 0 : speedNorm * speedNorm * 0.22, now, 0.08);

    // Lake hydroplane scooping hiss & spray
    nodes.scoop.g.gain.setTargetAtTime(flight.scooping ? 0.42 : 0, now, 0.06);

    // Pressurized retardant salvo cascade
    nodes.drop.g.gain.setTargetAtTime(flight.dropping ? 0.48 : 0, now, 0.05);

    // Cockpit stall warning pulse
    if (flight.stalling && !flight.crashed) {
      stallBeepTimer -= dt;
      if (stallBeepTimer <= 0) {
        playTone(880, 0.11, 'square', 0.14);
        stallBeepTimer = 0.26;
      }
    } else {
      stallBeepTimer = 0;
    }

    if (events.touchdownChirp) {
      playTone(210, 0.14, 'triangle', 0.24);
    }
    if (events.justLanded) {
      playTone(523.25, 0.16, 'triangle', 0.20);
      setTimeout(() => playTone(659.25, 0.22, 'triangle', 0.20), 120);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (nodes && ctx) {
      nodes.master.gain.setTargetAtTime(muted ? 0 : 0.34, ctx.currentTime, 0.04);
    }
    return muted;
  }

  return {
    unlock,
    update,
    toggleMute,
    playClick: () => playTone(420, 0.05, 'triangle', 0.12),
    isMuted: () => muted,
  };
}
