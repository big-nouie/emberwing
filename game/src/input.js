// Keyboard + drag-to-steer mouse flight yoke and one-shot cockpit control queue (incl. 1-6 sorties).

import { clamp } from './math3d.js';

const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const TOGGLES = { KeyC: 'toggleCamera', KeyF: 'toggleFlaps', KeyG: 'toggleGear', KeyM: 'toggleMute', KeyH: 'toggleHelp', KeyR: 'restart', KeyN: 'nextSortie' };

export function createInputController(el) {
  const keys = new Set();
  const ones = { toggleCamera: false, toggleFlaps: false, toggleGear: false, toggleMute: false, toggleHelp: false, restart: false, nextSortie: false, selectSortie: -1 };
  let dragging = false, mRoll = 0, mPitch = 0, mDrop = false, interacted = false, wheelThr = 0;

  const setMouse = (e) => {
    const r = el.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
    mRoll = Math.abs(nx) < 0.06 ? 0 : clamp(nx * 1.15, -1, 1);
    mPitch = Math.abs(ny) < 0.06 ? 0 : clamp(ny * 1.15, -1, 1);
  };

  window.addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      interacted = true;
      if (TOGGLES[e.code]) ones[TOGGLES[e.code]] = true;
      if (e.code.startsWith('Digit')) { const n = Number(e.code[5]); if (n >= 1 && n <= 6) ones.selectSortie = n - 1; }
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); dragging = false; mDrop = false; mRoll = 0; mPitch = 0; });
  el.addEventListener('pointerdown', (e) => { interacted = true; if (e.button === 2) mDrop = true; else if (e.button === 0) { dragging = true; setMouse(e); } });
  window.addEventListener('pointermove', (e) => { if (dragging) setMouse(e); });
  window.addEventListener('pointerup', (e) => { if (e.button === 2) mDrop = false; if (e.button === 0) { dragging = false; mRoll = 0; mPitch = 0; } });
  el.addEventListener('wheel', (e) => { interacted = true; wheelThr += e.deltaY < 0 ? 0.08 : -0.08; }, { passive: true });
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  function sample() {
    const pitch = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    const roll = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const yaw = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    let throttleDelta = (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal') ? 1 : 0)
                      - (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus') ? 1 : 0);
    if (Math.abs(wheelThr) > 0.001) { throttleDelta += wheelThr * 8; wheelThr = 0; }

    const out = {
      pitch: clamp(pitch + (dragging ? mPitch : 0), -1, 1),
      roll: clamp(roll + (dragging ? mRoll : 0), -1, 1),
      yaw, throttleDelta, throttleSet: null,
      drop: keys.has('Space') || mDrop, brakes: keys.has('KeyB'),
      ...ones, hasPlayerInteracted: interacted,
    };
    for (const k of Object.keys(ones)) ones[k] = k === 'selectSortie' ? -1 : false;
    return out;
  }

  return { sample };
}
