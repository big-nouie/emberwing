// EmberWing main application loop: wires together WebGL2 rendering, 6-DOF flight physics,
// wildfire suppression simulation, procedural Web Audio, dual cameras, HUD, and deterministic
// showcase modes (?shot=cover|cockpit|action|approach).

import { createAudioEngine } from './audio.js';
import { createCamera } from './camera.js';
import { UNITS, WORLD } from './config.js';
import { createFireSystem } from './fire-system.js';
import { createFlightState, stepFlightModel } from './flight-model.js';
import { createHud } from './hud.js';
import { createInputController } from './input.js';
import { basisFromEuler, createRng, shortestAngleRad } from './math3d.js';
import { createMissionManager } from './missions.js';
import { createParticleSystem } from './particles.js';
import { createRenderer } from './renderer.js';
import { stageShowcaseShot } from './shots.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 2026);

const renderer = createRenderer(glCanvas);
const hud = createHud(hudCanvas);
const input = createInputController(glCanvas);
const audio = createAudioEngine();
const camera = createCamera();
const mission = createMissionManager();
const particles = createParticleSystem(shotSeed);

let flight = null;
let fireSystem = null;
let simTime = 0;
let showControlsHint = !shotName;
let dropRng = createRng(shotSeed + 17);

function resizeCanvases() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(window.innerWidth * dpr));
  const h = Math.max(1, Math.floor(window.innerHeight * dpr));
  if (glCanvas.width !== w || glCanvas.height !== h) {
    glCanvas.width = w;
    glCanvas.height = h;
    hudCanvas.width = w;
    hudCanvas.height = h;
  }
}

function startSortie(index) {
  const sortie = mission.resetSortie(index);
  flight = createFlightState(sortie);
  fireSystem = createFireSystem(sortie, shotSeed + index * 31);
  dropRng = createRng(shotSeed + index * 113);
  particles.clear();
  simTime = 0;
  // Pre-warm initial wildfire smoke plumes so landmarks are immediately visible at launch
  for (let i = 0; i < 90; i += 1) {
    simTime += 1 / 30;
    fireSystem.update(1 / 30, simTime, sortie, particles);
    particles.update(1 / 30);
  }
  mission.update(0.05, flight, fireSystem);
  camera.snapTo(flight);
  statusEl.textContent = `EmberWing ${sortie.code}: ${sortie.name}`;
}

resizeCanvases();
window.addEventListener('resize', resizeCanvases);
startSortie(0);

// If launched with ?shot=cover|cockpit|action|approach, stage and freeze one crisp deterministic frame
if (shotName) {
  simTime = stageShowcaseShot(shotName, { flight, fireSystem, mission, particles, camera });
  const aspect = glCanvas.width / Math.max(1, glCanvas.height);
  const camState = camera.update(flight, 1 / 60, simTime, aspect);
  renderer.render(camState, flight, fireSystem, mission, particles, simTime);
  hud.render(camState, flight, fireSystem, mission, false);
  window.__emberwingReady = true;
} else {
  let lastNow = performance.now();
  let accumulator = 0;

  /** Gentle hands-off scenic trim autopilot until the player touches any flight control. */
  function computeHandsOffAssist(controls) {
    if (controls.hasPlayerInteracted) return controls;
    const wp = mission.getWaypoint();
    let targetHdg = flight.heading;
    let targetAlt = 148;
    if (wp) {
      targetHdg = Math.atan2(wp.pos[0] - flight.pos[0], -(wp.pos[2] - flight.pos[2]));
      targetAlt = Math.max(125, wp.pos[1] + 24);
    }
    const hdgErr = shortestAngleRad(flight.heading, targetHdg);
    const desiredRoll = Math.max(-0.42, Math.min(0.42, hdgErr * 0.9));
    const desiredPitch = Math.max(-0.14, Math.min(0.18, (targetAlt - flight.pos[1]) * 0.004));
    return {
      ...controls,
      roll: Math.max(-1, Math.min(1, (desiredRoll - flight.roll) * 2.2)),
      pitch: Math.max(-1, Math.min(1, (desiredPitch - flight.pitch) * 2.4)),
      throttleSet: 0.74,
    };
  }

  function frame(now) {
    const dtFrame = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    accumulator += dtFrame;

    let controls = input.sample();
    if (controls.hasPlayerInteracted) audio.unlock();

    if (controls.toggleCamera) {
      camera.toggleMode();
      camera.snapTo(flight);
      audio.playClick();
    }
    if (controls.toggleFlaps || controls.toggleGear) audio.playClick();
    if (controls.toggleMute) audio.toggleMute();
    if (controls.toggleHelp) showControlsHint = !showControlsHint;
    if (controls.restart) {
      startSortie(mission.getSortieIndex());
    } else if (controls.nextSortie) {
      startSortie(mission.getSortieIndex() + 1);
    } else if (controls.selectSortie >= 0) {
      startSortie(controls.selectSortie);
    }

    const sortie = mission.getSortie();
    let stepEvents = {
      dropVolume: 0,
      scoopAmount: 0,
      justLanded: false,
      justCrashed: false,
      thermalStrength: 0,
      touchdownChirp: false,
    };

    while (accumulator >= WORLD.simStep) {
      const activeControls = computeHandsOffAssist(controls);
      stepEvents = stepFlightModel(flight, activeControls, sortie, fireSystem, WORLD.simStep);

      if (stepEvents.dropVolume > 0) {
        fireSystem.spawnRetardantDrop(flight.pos, flight.vel, stepEvents.dropVolume, particles, dropRng);
      }

      if (flight.waterSprayIntensity > 0.05) {
        const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
        particles.emitWaterScoopSpray(flight.pos, b.right, b.forward, flight.waterSprayIntensity, WORLD.simStep);
      }

      fireSystem.update(WORLD.simStep, simTime, sortie, particles);
      particles.update(WORLD.simStep);
      mission.update(WORLD.simStep, flight, fireSystem);
      audio.update(flight, stepEvents, WORLD.simStep);

      // Clear one-shot toggle flags after first sub-step
      controls = { ...controls, toggleFlaps: false, toggleGear: false };
      simTime += WORLD.simStep;
      accumulator -= WORLD.simStep;
    }

    const aspect = glCanvas.width / Math.max(1, glCanvas.height);
    const camState = camera.update(flight, dtFrame, simTime, aspect);
    renderer.render(camState, flight, fireSystem, mission, particles, simTime);
    hud.render(camState, flight, fireSystem, mission, showControlsHint);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
