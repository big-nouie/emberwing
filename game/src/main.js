// EmberWing bootstrap: wires WebGL2 renderer, decoupled 60 Hz sim loop, 6-sortie campaign,
// Web Audio, dual cameras, HUD, and deterministic showcase staging.

import { createAudioEngine } from './audio.js';
import { createCamera } from './camera.js';
import { createHud } from './cockpit/hud-flight-tapes.js';
import { createInputController } from './input.js';
import { createRng } from './math3d.js';
import { createCampaignManager } from './missions/campaign-6-sorties.js';
import { createParticleSystem } from './particles.js';
import { createRenderer } from './renderer.js';
import { stageShowcaseShot } from './shots.js';
import { createFlightState } from './sim/aerodynamics-stall.js';
import { createFixedStepLoop } from './sim/fixed-step-loop.js';
import { createFireSystem } from './world/wildfire-smoke-sim.js';

const glCanvas = document.getElementById('gl'), hudCanvas = document.getElementById('hud'), statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search), shotName = params.get('shot'), seed = Number(params.get('seed') || 2026);

const renderer = createRenderer(glCanvas), hud = createHud(hudCanvas), input = createInputController(glCanvas);
const audio = createAudioEngine(), camera = createCamera(), mission = createCampaignManager();
const particles = createParticleSystem(seed), simLoop = createFixedStepLoop();

let flight = null, fireSystem = null, simTime = 0, showHint = !shotName, dropRng = createRng(seed + 17);

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(window.innerWidth * dpr)), h = Math.max(1, Math.floor(window.innerHeight * dpr));
  if (glCanvas.width !== w || glCanvas.height !== h) { glCanvas.width = hudCanvas.width = w; glCanvas.height = hudCanvas.height = h; }
}

function startSortie(index, prewarm = true) {
  const sortie = mission.resetSortie(index);
  flight = createFlightState(sortie); fireSystem = createFireSystem(sortie, seed + index * 31);
  dropRng = createRng(seed + index * 113); particles.clear(); simLoop.reset(); simTime = 0;
  if (prewarm) for (let i = 0; i < 90; i += 1) { simTime += 1 / 30; fireSystem.update(1 / 30, simTime, sortie, particles); particles.update(1 / 30); }
  mission.update(0.05, flight, fireSystem); camera.snapTo(flight);
  statusEl.textContent = `EmberWing ${sortie.code}: ${sortie.name}`;
  return { flight, fireSystem, sortie };
}

resize();
window.addEventListener('resize', resize);
startSortie(0, !shotName);

if (shotName) {
  ({ simTime, flight, fireSystem } = stageShowcaseShot(shotName, { selectSortie: startSortie, mission, particles, camera }));
  const cam = camera.update(flight, 1 / 60, simTime, glCanvas.width / Math.max(1, glCanvas.height));
  renderer.render(cam, flight, fireSystem, mission, particles, simTime);
  hud.render(cam, flight, fireSystem, mission, false);
  window.__emberwingReady = true;
} else {
  let lastNow = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
    const controls = input.sample();
    if (controls.hasPlayerInteracted) audio.unlock();
    if (controls.toggleCamera) { camera.toggleMode(); camera.snapTo(flight); audio.playClick(); }
    if (controls.toggleFlaps || controls.toggleGear) audio.playClick();
    if (controls.toggleMute) audio.toggleMute();
    if (controls.toggleHelp) showHint = !showHint;
    if (controls.restart) startSortie(mission.getSortieIndex());
    else if (controls.nextSortie) startSortie(mission.getSortieIndex() + 1);
    else if (controls.selectSortie >= 0) startSortie(controls.selectSortie);

    simTime = simLoop.advance(dt, { flight, fireSystem, mission, particles, audio, controls, dropRng, simTime });
    const cam = camera.update(flight, dt, simTime, glCanvas.width / Math.max(1, glCanvas.height));
    renderer.render(cam, flight, fireSystem, mission, particles, simTime);
    hud.render(cam, flight, fireSystem, mission, showHint);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
