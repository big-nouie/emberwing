// Procedural offline Web Audio engine: twin-turboprop resonance, airspeed wind rush,
// lake scooping spray, pressurized retardant salvo, stall warning horn, and landing chimes.

import { clamp } from './math3d.js';

export function createAudioEngine() {
  let ctx = null, muted = false, started = false, nodes = null, stallTimer = 0;

  function init() {
    if (started) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx(); started = true;

    const master = ctx.createGain(); master.gain.value = muted ? 0 : 0.34; master.connect(ctx.destination);
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    const engFlt = ctx.createBiquadFilter(); engFlt.type = 'lowpass'; engFlt.frequency.value = 240;
    engFlt.connect(engGain); engGain.connect(master);

    const mkOsc = (type, freq) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(engFlt); o.start(); return o;
    };
    const propL = mkOsc('sawtooth', 72), propR = mkOsc('triangle', 73.6), sub = mkOsc('sine', 36);

    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0, last = 0; i < ch.length; i += 1) {
      const w = Math.random() * 2 - 1; last = (last + 0.06 * w) / 1.06; ch[i] = clamp(w * 0.45 + last * 1.4, -1, 1);
    }
    const mkNoise = (type, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(flt); flt.connect(g); g.connect(master); s.start();
      return { flt, g };
    };

    nodes = {
      master, engGain, engFlt, propL, propR, sub,
      wind: mkNoise('bandpass', 520, 0.7), scoop: mkNoise('bandpass', 1450, 0.9), drop: mkNoise('lowpass', 780, 0.8),
    };
  }

  function playTone(freq, dur, type = 'sine', vol = 0.22) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(nodes.master); o.start(now); o.stop(now + dur + 0.02);
  }

  function update(flight, ev, dt) {
    if (!nodes || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, rpm = clamp(flight.rpm, 0, 1), hz = 44 + rpm * 68;
    nodes.propL.frequency.setTargetAtTime(hz, now, 0.06);
    nodes.propR.frequency.setTargetAtTime(hz * 1.022, now, 0.06);
    nodes.sub.frequency.setTargetAtTime(hz * 0.5, now, 0.06);
    nodes.engFlt.frequency.setTargetAtTime(160 + rpm * 520, now, 0.08);
    nodes.engGain.gain.setTargetAtTime(flight.crashed ? 0 : 0.14 + rpm * 0.18, now, 0.08);

    const sn = clamp(flight.airspeed / 95, 0, 1);
    nodes.wind.flt.frequency.setTargetAtTime(320 + sn * 950, now, 0.08);
    nodes.wind.g.gain.setTargetAtTime(flight.crashed ? 0 : sn * sn * 0.22, now, 0.08);
    nodes.scoop.g.gain.setTargetAtTime(flight.scooping ? 0.42 : 0, now, 0.06);
    nodes.drop.g.gain.setTargetAtTime(flight.dropping ? 0.48 : 0, now, 0.05);

    if (flight.stalling && !flight.crashed) {
      stallTimer -= dt;
      if (stallTimer <= 0) { playTone(880, 0.11, 'square', 0.14); stallTimer = 0.26; }
    } else stallTimer = 0;

    if (ev.touchdownChirp) playTone(210, 0.14, 'triangle', 0.24);
    if (ev.justLanded) {
      playTone(523.25, 0.16, 'triangle', 0.20);
      setTimeout(() => playTone(659.25, 0.22, 'triangle', 0.20), 120);
    }
  }

  return {
    unlock: () => { if (!started) init(); if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); },
    update,
    toggleMute: () => { muted = !muted; if (nodes && ctx) nodes.master.gain.setTargetAtTime(muted ? 0 : 0.34, ctx.currentTime, 0.04); return muted; },
    playClick: () => playTone(420, 0.05, 'triangle', 0.12),
    isMuted: () => muted,
  };
}
