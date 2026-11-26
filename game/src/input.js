// Responsive keyboard + mouse flight control handler for EmberWing.
// Supports simultaneous keyboard flight controls and smooth drag-to-steer mouse yoke,
// plus one-shot toggle queues for flaps, gear, camera view, sortie skip, and restart.

import { clamp } from './math3d.js';

export function createInputController(targetElement) {
  const keys = new Set();
  const oneShots = {
    toggleCamera: false,
    toggleFlaps: false,
    toggleGear: false,
    toggleMute: false,
    toggleHelp: false,
    restart: false,
    nextSortie: false,
    selectSortie: -1,
  };

  let mouseDragging = false;
  let mouseRoll = 0;
  let mousePitch = 0;
  let mouseDrop = false;
  let hasPlayerInteracted = false;

  const preventKeys = new Set([
    'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ]);

  function onKeyDown(e) {
    if (preventKeys.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      hasPlayerInteracted = true;
      if (e.code === 'KeyC') oneShots.toggleCamera = true;
      if (e.code === 'KeyF') oneShots.toggleFlaps = true;
      if (e.code === 'KeyG') oneShots.toggleGear = true;
      if (e.code === 'KeyM') oneShots.toggleMute = true;
      if (e.code === 'KeyH') oneShots.toggleHelp = true;
      if (e.code === 'KeyR') oneShots.restart = true;
      if (e.code === 'KeyN') oneShots.nextSortie = true;
      if (e.code === 'Digit1') oneShots.selectSortie = 0;
      if (e.code === 'Digit2') oneShots.selectSortie = 1;
      if (e.code === 'Digit3') oneShots.selectSortie = 2;
      if (e.code === 'Digit4') oneShots.selectSortie = 3;
    }
    keys.add(e.code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
    mouseDragging = false;
    mouseDrop = false;
    mouseRoll = 0;
    mousePitch = 0;
  }

  function updateMouseAxes(e) {
    const rect = targetElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    // Small deadzone near center for crisp hands-off tracking
    mouseRoll = Math.abs(nx) < 0.06 ? 0 : clamp(nx * 1.15, -1, 1);
    mousePitch = Math.abs(ny) < 0.06 ? 0 : clamp(ny * 1.15, -1, 1);
  }

  function onPointerDown(e) {
    hasPlayerInteracted = true;
    if (e.button === 2) {
      mouseDrop = true;
    } else if (e.button === 0) {
      mouseDragging = true;
      updateMouseAxes(e);
    }
  }

  function onPointerMove(e) {
    if (mouseDragging) updateMouseAxes(e);
  }

  function onPointerUp(e) {
    if (e.button === 2) mouseDrop = false;
    if (e.button === 0) {
      mouseDragging = false;
      mouseRoll = 0;
      mousePitch = 0;
    }
  }

  function onWheel(e) {
    hasPlayerInteracted = true;
    wheelThrottle += e.deltaY < 0 ? 0.08 : -0.08;
  }

  let wheelThrottle = 0;

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  targetElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  targetElement.addEventListener('wheel', onWheel, { passive: true });
  targetElement.addEventListener('contextmenu', (e) => e.preventDefault());

  function sample() {
    let pitch = 0;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitch += 1;  // Pull stick back -> nose UP
    if (keys.has('KeyW') || keys.has('ArrowUp'))   pitch -= 1;  // Push stick forward -> nose DOWN

    let roll = 0;
    if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft'))  roll -= 1;

    let yaw = 0;
    if (keys.has('KeyE')) yaw += 1;
    if (keys.has('KeyQ')) yaw -= 1;

    let throttleDelta = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 1;
    if (Math.abs(wheelThrottle) > 0.001) {
      throttleDelta += wheelThrottle * 8;
      wheelThrottle = 0;
    }

    const out = {
      pitch: clamp(pitch + (mouseDragging ? mousePitch : 0), -1, 1),
      roll: clamp(roll + (mouseDragging ? mouseRoll : 0), -1, 1),
      yaw,
      throttleDelta,
      throttleSet: null,
      drop: keys.has('Space') || mouseDrop,
      brakes: keys.has('KeyB'),
      toggleCamera: oneShots.toggleCamera,
      toggleFlaps: oneShots.toggleFlaps,
      toggleGear: oneShots.toggleGear,
      toggleMute: oneShots.toggleMute,
      toggleHelp: oneShots.toggleHelp,
      restart: oneShots.restart,
      nextSortie: oneShots.nextSortie,
      selectSortie: oneShots.selectSortie,
      hasPlayerInteracted,
    };

    // Consume one-shot triggers
    oneShots.toggleCamera = false;
    oneShots.toggleFlaps = false;
    oneShots.toggleGear = false;
    oneShots.toggleMute = false;
    oneShots.toggleHelp = false;
    oneShots.restart = false;
    oneShots.nextSortie = false;
    oneShots.selectSortie = -1;

    return out;
  }

  return { sample };
}
