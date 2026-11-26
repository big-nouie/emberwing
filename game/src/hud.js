// Sleek high-contrast translucent vector flight HUD & tactical Alpine Canyon minimap.
// Engineered for instant readability both at full 1280x720 desktop play and 768x480 contact-sheet scale.
// Zero full-screen blocking modals — flight opens immediately in live golden-hour view.

import { CAM_COCKPIT } from './camera.js';
import { drawCockpitOverlay } from './cockpit-panel.js';
import { COLORS, RUNWAY, UNITS, WORLD } from './config.js';
import { evaluatePapi } from './flight-model.js';
import { clamp, projectPoint, wrapAngleDeg } from './math3d.js';
import { PHASE_APPROACH, PHASE_COMPLETE } from './missions.js';
import { lakeCenterX, lakeHalfWidth } from './terrain.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draws the top-center rotating aviation heading compass tape with waypoint & wind bugs. */
function drawHeadingTape(ctx, width, flight, sortie, wp) {
  const cx = width * 0.5;
  const w = Math.min(440, width * 0.36);
  const h = 44;
  const y = 14;
  const hdg = wrapAngleDeg(flight.heading * UNITS.radToDeg);

  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 22, 0.62)';
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.4;
  drawRoundRect(ctx, cx - w * 0.5, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  // Clip inner sliding ticks
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w * 0.5 + 8, y, w - 16, h);
  ctx.clip();

  const pxPerDeg = 4.4;
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const startDeg = Math.floor((hdg - 55) / 5) * 5;
  const endDeg = hdg + 55;

  ctx.font = '700 13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let d = startDeg; d <= endDeg; d += 5) {
    const x = cx + (d - hdg) * pxPerDeg;
    const norm = wrapAngleDeg(d);
    const major = norm % 15 === 0;
    ctx.strokeStyle = major ? COLORS.hudPrimary : 'rgba(118, 255, 180, 0.45)';
    ctx.lineWidth = major ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y + h - 4);
    ctx.lineTo(x, y + h - (major ? 14 : 9));
    ctx.stroke();
    if (major) {
      const lbl = cardinals[norm] ?? String(norm).padStart(3, '0');
      ctx.fillStyle = cardinals[norm] ? COLORS.hudAmber : COLORS.hudPrimary;
      ctx.fillText(lbl, x, y + 6);
    }
  }

  // Waypoint heading chevron bug on tape
  if (wp) {
    const brg = wrapAngleDeg(Math.atan2(wp.pos[0] - flight.pos[0], -(wp.pos[2] - flight.pos[2])) * UNITS.radToDeg);
    let diff = brg - hdg;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    const bx = clamp(cx + diff * pxPerDeg, cx - w * 0.5 + 14, cx + w * 0.5 - 14);
    ctx.fillStyle = wp.hudColor;
    ctx.beginPath();
    ctx.moveTo(bx, y + h - 2);
    ctx.lineTo(bx - 7, y + h - 13);
    ctx.lineTo(bx + 7, y + h - 13);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Bold center digital HDG readout badge
  const bw = 82;
  ctx.fillStyle = 'rgba(7, 13, 21, 0.92)';
  ctx.strokeStyle = COLORS.hudPrimary;
  ctx.lineWidth = 2;
  drawRoundRect(ctx, cx - bw * 0.5, y + h - 3, bw, 26, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, cx, y + h + 10);

  // Wind indicator pill right next to heading badge
  const windKts = Math.round(Math.hypot(sortie.windX, sortie.windZ) * UNITS.msToKnots);
  const windDirDeg = wrapAngleDeg(Math.atan2(-sortie.windX, sortie.windZ) * UNITS.radToDeg);
  ctx.fillStyle = 'rgba(8, 14, 22, 0.66)';
  drawRoundRect(ctx, cx + w * 0.5 + 10, y + 4, 114, 34, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(128, 232, 194, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#9fd8f0';
  ctx.font = '700 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('WIND', cx + w * 0.5 + 18, y + 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px monospace';
  ctx.fillText(`${String(Math.round(windDirDeg)).padStart(3, '0')}° / ${windKts}KT`, cx + w * 0.5 + 18, y + 29);

  ctx.restore();
}

/** Draws crisp scrolling Airspeed (left) and Altitude (right) aviation tapes. */
function drawSideTapes(ctx, width, height, flight) {
  const cy = height * 0.41;
  const tapeH = Math.min(236, height * 0.36);
  const tapeW = 88;
  const leftX = 24;
  const rightX = width - 24 - tapeW;

  const knots = flight.airspeed * UNITS.msToKnots;
  const altFt = Math.max(0, flight.pos[1] * UNITS.mToFeet);
  const aglFt = Math.max(0, Math.round(flight.altitudeAgl * UNITS.mToFeet));
  const vFpm = Math.round(flight.verticalSpeed * UNITS.msToFpm);

  ctx.save();

  // --- LEFT TAPE: AIRSPEED (KTS) ---
  ctx.fillStyle = 'rgba(8, 14, 22, 0.54)';
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.4;
  drawRoundRect(ctx, leftX, cy - tapeH * 0.5, tapeW, tapeH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(leftX, cy - tapeH * 0.5 + 4, tapeW, tapeH - 8);
  ctx.clip();

  const pxPerKt = 3.2;
  // Red stall speed danger band along left edge
  const stallKts = (flight.flapsPos > 0.5 ? 54 : 68);
  const stallY = cy + (knots - stallKts) * pxPerKt;
  ctx.fillStyle = 'rgba(255, 68, 64, 0.58)';
  ctx.fillRect(leftX + tapeW - 7, stallY, 7, tapeH);

  const minTick = Math.max(0, Math.floor((knots - 50) / 10) * 10);
  const maxTick = knots + 50;
  ctx.font = '700 13px monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let k = minTick; k <= maxTick; k += 10) {
    const ty = cy - (k - knots) * pxPerKt;
    const major = k % 20 === 0;
    ctx.strokeStyle = major ? COLORS.hudPrimary : COLORS.hudDim;
    ctx.lineWidth = major ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(leftX + tapeW - 4, ty);
    ctx.lineTo(leftX + tapeW - (major ? 16 : 10), ty);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = COLORS.hudPrimary;
      ctx.fillText(String(k), leftX + tapeW - 20, ty);
    }
  }
  ctx.restore();

  // Center Airspeed digital readout box (clean two-row layout with zero text overlap)
  ctx.fillStyle = flight.stalling ? 'rgba(175, 22, 22, 0.94)' : 'rgba(7, 13, 21, 0.94)';
  ctx.strokeStyle = flight.stalling ? '#ff544f' : COLORS.hudPrimary;
  ctx.lineWidth = 2;
  drawRoundRect(ctx, leftX - 4, cy - 23, tapeW + 10, 46, 7);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#90c9b0';
  ctx.font = '700 10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SPD', leftX + 4, cy - 12);
  ctx.fillStyle = '#a4c8d8';
  ctx.textAlign = 'right';
  ctx.fillText('KTS', leftX + tapeW - 1, cy - 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px monospace';
  ctx.fillText(`${Math.round(knots)}`, leftX + tapeW - 1, cy + 9);

  // Throttle & Fuel compact bars beneath Airspeed Tape
  const propY = cy + tapeH * 0.5 + 10;
  ctx.fillStyle = 'rgba(8, 14, 22, 0.64)';
  drawRoundRect(ctx, leftX, propY, tapeW, 56, 7);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#a4d6c4';
  ctx.font = '700 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`THR ${Math.round(flight.throttle * 100)}%`, leftX + 8, propY + 14);
  ctx.fillStyle = '#1b2633';
  ctx.fillRect(leftX + 8, propY + 20, tapeW - 16, 6);
  ctx.fillStyle = COLORS.hudPrimary;
  ctx.fillRect(leftX + 8, propY + 20, (tapeW - 16) * flight.throttle, 6);

  ctx.fillStyle = flight.fuel < 0.22 ? '#ff645e' : '#ffcf74';
  ctx.fillText(`FUEL ${Math.round(flight.fuel * 100)}%`, leftX + 8, propY + 39);
  ctx.fillStyle = '#1b2633';
  ctx.fillRect(leftX + 8, propY + 45, tapeW - 16, 6);
  ctx.fillStyle = flight.fuel < 0.22 ? '#ff4f4b' : '#ffbe4f';
  ctx.fillRect(leftX + 8, propY + 45, (tapeW - 16) * flight.fuel, 6);

  // --- RIGHT TAPE: ALTITUDE (FT) & VSI ---
  ctx.fillStyle = 'rgba(8, 14, 22, 0.54)';
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.4;
  drawRoundRect(ctx, rightX, cy - tapeH * 0.5, tapeW, tapeH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(rightX, cy - tapeH * 0.5 + 4, tapeW, tapeH - 8);
  ctx.clip();

  const pxPerFt = 0.28;
  const minAlt = Math.max(0, Math.floor((altFt - 520) / 100) * 100);
  const maxAlt = altFt + 520;
  ctx.font = '700 13px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let a = minAlt; a <= maxAlt; a += 100) {
    const ty = cy - (a - altFt) * pxPerFt;
    const major = a % 200 === 0;
    ctx.strokeStyle = major ? COLORS.hudPrimary : COLORS.hudDim;
    ctx.lineWidth = major ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(rightX + 4, ty);
    ctx.lineTo(rightX + (major ? 16 : 10), ty);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = COLORS.hudPrimary;
      ctx.fillText(String(a), rightX + 20, ty);
    }
  }
  ctx.restore();

  // Center Altitude digital box (clean two-row layout with zero text overlap)
  ctx.fillStyle = 'rgba(7, 13, 21, 0.94)';
  ctx.strokeStyle = COLORS.hudPrimary;
  ctx.lineWidth = 2;
  drawRoundRect(ctx, rightX - 6, cy - 23, tapeW + 10, 46, 7);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#90c9b0';
  ctx.font = '700 10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ALT', rightX + 2, cy - 12);
  ctx.fillStyle = '#a4c8d8';
  ctx.textAlign = 'right';
  ctx.fillText('FT', rightX + tapeW - 1, cy - 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px monospace';
  ctx.fillText(`${Math.round(altFt)}`, rightX + tapeW - 1, cy + 9);

  // AGL & Vertical Speed box beneath Altitude Tape
  ctx.fillStyle = 'rgba(8, 14, 22, 0.64)';
  drawRoundRect(ctx, rightX, propY, tapeW, 56, 7);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = '700 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = aglFt < 80 ? '#5ee6ff' : '#a4d6c4';
  ctx.fillText(`AGL ${aglFt}`, rightX + 8, propY + 20);
  ctx.fillStyle = vFpm < -650 ? '#ff645e' : '#e4f7ff';
  const sign = vFpm >= 0 ? '+' : '';
  ctx.fillText(`VS ${sign}${vFpm}`, rightX + 8, propY + 42);

  ctx.restore();
}

/** Draws subtle translucent center pitch ladder & bank indicator in chase view. */
function drawChasePitchLadder(ctx, width, height, flight) {
  const cx = width * 0.5;
  const cy = height * 0.44;
  const pxPerDeg = 4.6;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll);
  const pShift = flight.pitch * UNITS.radToDeg * pxPerDeg;

  ctx.strokeStyle = 'rgba(118, 255, 180, 0.65)';
  ctx.fillStyle = 'rgba(118, 255, 180, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.font = '700 11px monospace';
  ctx.textBaseline = 'middle';

  // Horizon reference bars
  ctx.beginPath();
  ctx.moveTo(-98, pShift);
  ctx.lineTo(-34, pShift);
  ctx.moveTo(34, pShift);
  ctx.lineTo(98, pShift);
  ctx.stroke();

  for (const deg of [-20, -10, 10, 20]) {
    const py = pShift - deg * pxPerDeg;
    ctx.setLineDash(deg < 0 ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(-48, py);
    ctx.lineTo(-24, py);
    ctx.moveTo(24, py);
    ctx.lineTo(48, py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'right';
    ctx.fillText(String(deg), -53, py);
    ctx.textAlign = 'left';
    ctx.fillText(String(deg), 53, py);
  }
  ctx.restore();

  // Center boresight chevron
  ctx.save();
  ctx.strokeStyle = 'rgba(118, 255, 180, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy);
  ctx.lineTo(cx - 7, cy);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx + 7, cy);
  ctx.lineTo(cx + 18, cy);
  ctx.stroke();
  ctx.restore();
}

/** Draws the tactical canyon radar minimap (bottom-left): lake curve, fires, runway & aircraft. */
function drawTacticalMinimap(ctx, height, flight, fireSystem, mission) {
  const size = 164;
  const x0 = 22;
  const y0 = height - size - 20;
  const cx = x0 + size * 0.5;
  const cy = y0 + size * 0.5;
  const scale = size / 2850; // Covers ~2.85 km canyon tactical radius

  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 23, 0.72)';
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.6;
  drawRoundRect(ctx, x0, y0, size, size, 12);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  drawRoundRect(ctx, x0 + 2, y0 + 2, size - 4, size - 4, 10);
  ctx.clip();

  // Subtle radar range rings
  ctx.strokeStyle = 'rgba(118, 255, 180, 0.14)';
  ctx.lineWidth = 1;
  for (const r of [34, 68]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const toMap = (wx, wz) => [cx + wx * scale, cy + wz * scale];

  // Emerald Lake polygon ribbon
  ctx.fillStyle = 'rgba(42, 178, 212, 0.45)';
  ctx.beginPath();
  for (let z = -1250; z <= 1250; z += 100) {
    const [mx, my] = toMap(lakeCenterX(z) - lakeHalfWidth(z), z);
    if (z === -1250) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  }
  for (let z = 1250; z >= -1250; z -= 100) {
    const [mx, my] = toMap(lakeCenterX(z) + lakeHalfWidth(z), z);
    ctx.lineTo(mx, my);
  }
  ctx.closePath();
  ctx.fill();

  // Mountain Runway 36 bar
  const [rx, ry] = toMap(RUNWAY.centerX, RUNWAY.centerZ);
  ctx.fillStyle = '#56ff9b';
  ctx.fillRect(rx - 3, ry - (RUNWAY.length * scale) * 0.5, 6, RUNWAY.length * scale);

  // Wildfire sectors (pulsing red-orange glow when active, muted gray when contained)
  for (const sec of fireSystem.sectors) {
    const [fx, fy] = toMap(sec.x, sec.z);
    if (sec.contained) {
      ctx.fillStyle = 'rgba(120, 255, 175, 0.35)';
      ctx.beginPath();
      ctx.arc(fx, fy, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 92, 24, 0.38)';
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(8, sec.radius * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5e1f';
      ctx.beginPath();
      ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dashed track line from aircraft to active waypoint
  const [px, py] = toMap(flight.pos[0], flight.pos[2]);
  const wp = mission.getWaypoint();
  if (wp) {
    const [wx, wy] = toMap(wp.pos[0], wp.pos[2]);
    ctx.strokeStyle = wp.hudColor;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(wx, wy);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Player EW-415 aircraft heading chevron
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(flight.heading);
  ctx.fillStyle = '#ffdf38';
  ctx.strokeStyle = '#11161d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Map header tag
  ctx.fillStyle = '#8ef5c0';
  ctx.font = '700 10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CANYON TAC-MAP · N↑', x0 + 10, y0 + 14);
  ctx.restore();
}

/** Draws the bottom-right Water Tank, Fire Containment, Hull, and Config Systems Panel. */
function drawSystemsCluster(ctx, width, height, flight, fireSystem, mission, papi) {
  const w = 248;
  const h = 148;
  const x = width - w - 22;
  const y = height - h - 20;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 23, 0.72)';
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.6;
  drawRoundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();

  const containPct = Math.round(fireSystem.getContainment() * 100);
  const waterPct = Math.round(flight.water * 100);
  const liters = Math.round(flight.water * 6100);

  // 1. Retardant / Water Tank Bar
  ctx.font = '700 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = flight.dropping ? '#ff645e' : '#66eeff';
  ctx.fillText(flight.scooping ? 'SCOOPING TANK' : flight.dropping ? 'DROPPING RETARDANT' : 'WATER TANK', x + 14, y + 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${waterPct}% (${liters}L)`, x + w - 14, y + 24);

  ctx.fillStyle = '#162330';
  drawRoundRect(ctx, x + 14, y + 32, w - 28, 14, 4);
  ctx.fill();
  ctx.fillStyle = flight.dropping ? '#ff4c42' : '#35e4ff';
  drawRoundRect(ctx, x + 14, y + 32, (w - 28) * clamp(flight.water, 0, 1), 14, 4);
  ctx.fill();

  // 2. Wildfire Containment Progress Bar
  ctx.textAlign = 'left';
  ctx.fillStyle = containPct >= 100 ? '#56ff9b' : '#ffbe4f';
  ctx.fillText('FIRE CONTAINMENT', x + 14, y + 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${containPct}%`, x + w - 14, y + 66);

  ctx.fillStyle = '#162330';
  drawRoundRect(ctx, x + 14, y + 74, w - 28, 14, 4);
  ctx.fill();
  ctx.fillStyle = containPct >= 100 ? '#4bff95' : '#ff8c2b';
  drawRoundRect(ctx, x + 14, y + 74, (w - 28) * clamp(fireSystem.getContainment(), 0, 1), 14, 4);
  ctx.fill();

  // 3. Aircraft Config Pills (GEAR / FLAPS / HULL / PAPI)
  const pillY = y + 104;
  const drawPill = (px, pw, text, active, activeCol) => {
    ctx.fillStyle = active ? activeCol : 'rgba(26, 36, 48, 0.85)';
    drawRoundRect(ctx, px, pillY, pw, 28, 6);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(130, 175, 200, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = active ? '#081016' : '#c0d4e6';
    ctx.font = '800 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px + pw * 0.5, pillY + 14);
  };

  drawPill(x + 14, 68, flight.gearPos > 0.5 ? 'GEAR DN' : 'GEAR UP', flight.gearPos > 0.5, '#52ff96');
  drawPill(x + 88, 72, flight.flapsPos > 0.5 ? 'FLAP LND' : 'FLAP UP', flight.flapsPos > 0.5, '#ffbe4f');
  drawPill(x + 166, 68, `HULL ${Math.round(flight.hull * 100)}%`, flight.hull < 0.45, '#ff544f');

  // If on Runway 36 final approach, show crisp PAPI glideslope bar right above the cluster
  if (mission.getPhase() === PHASE_APPROACH && papi.active) {
    const pW = 248;
    const pY = y - 42;
    ctx.fillStyle = 'rgba(8, 15, 23, 0.78)';
    drawRoundRect(ctx, x, pY, pW, 34, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(86, 255, 155, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#92f8be';
    ctx.font = '700 11px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`PAPI ${papi.angleDeg.toFixed(1)}°`, x + 12, pY + 17);
    for (let i = 0; i < 4; i += 1) {
      const isW = papi.lights[i] === 'white';
      ctx.fillStyle = isW ? '#fffbe2' : '#ff2e28';
      ctx.beginPath();
      ctx.arc(x + 132 + i * 26, pY + 17, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Projects the active objective waypoint (fire sector, lake scoop, or runway) into 3D screen space. */
function drawWorldTargetDiamond(ctx, width, height, cam, flight, mission) {
  const wp = mission.getWaypoint();
  if (!wp) return;
  const proj = projectPoint(wp.pos, cam.viewProj, width, height);
  if (!proj.visible || !proj.inFrame) return;

  const distM = Math.hypot(wp.pos[0] - flight.pos[0], wp.pos[2] - flight.pos[2]);
  const distNm = (distM / 1852).toFixed(2);

  ctx.save();
  ctx.translate(proj.x, proj.y);
  ctx.strokeStyle = wp.hudColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(14, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(-14, 0);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = 'rgba(8, 14, 22, 0.72)';
  drawRoundRect(ctx, -64, -38, 128, 20, 5);
  ctx.fill();
  ctx.fillStyle = wp.hudColor;
  ctx.font = '800 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${wp.shortLabel} · ${distNm} NM`, 0, -28);
  ctx.restore();
}

/** Draws top-left minimal non-blocking Sortie callsign badge and action banners. */
function drawSortieHeaderAndBanners(ctx, width, height, flight, fireSystem, mission, showControlsHint, isCockpit) {
  const sortie = mission.getSortie();
  const wp = mission.getWaypoint();

  ctx.save();
  // Compact top-left mission badge (never blocks aircraft or terrain)
  ctx.fillStyle = 'rgba(8, 14, 22, 0.68)';
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 1.4;
  drawRoundRect(ctx, 22, 14, 296, 54, 9);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffcf48';
  ctx.font = '800 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`EMBERWING EW-415  ·  ${sortie.code}`, 34, 33);

  ctx.fillStyle = wp ? wp.hudColor : '#e6f5ff';
  ctx.font = '700 11px monospace';
  ctx.fillText(wp ? wp.label : sortie.name.toUpperCase(), 34, 53);

  // Live action alerts (Scooping, Dropping, Stall, Heat, Direct Hit)
  const hitBanner = fireSystem.getHitBanner();
  let alertText = '';
  let alertCol = '#76ffb4';
  if (flight.stalling) {
    alertText = 'STALL WARNING — LOWER NOSE & ADD THROTTLE';
    alertCol = '#ff4440';
  } else if (flight.heat > 0.35) {
    alertText = 'EXTREME FIRE HEAT — CLIMB OUT OF PLUME';
    alertCol = '#ff7224';
  } else if (flight.scooping) {
    alertText = `SCOOPING EMERALD LAKE · TANK ${Math.round(flight.water * 100)}%`;
    alertCol = '#4aeaff';
  } else if (flight.dropping) {
    alertText = `RETARDANT SALVO ACTIVE · ${Math.round(flight.water * 100)}% REMAINING`;
    alertCol = '#ff5a52';
  } else if (hitBanner.timer > 0) {
    alertText = hitBanner.text;
    alertCol = '#66ff9e';
  }

  if (alertText) {
    const by = isCockpit ? 56 : 86;
    const bw = Math.min(460, alertText.length * 9.5 + 36);
    ctx.fillStyle = 'rgba(9, 14, 22, 0.80)';
    ctx.strokeStyle = alertCol;
    ctx.lineWidth = 1.8;
    drawRoundRect(ctx, width * 0.5 - bw * 0.5, by, bw, 30, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = alertCol;
    ctx.font = '800 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(alertText, width * 0.5, by + 15);
  }

  // Landing Grade Card on clean Runway 36 completion
  if (mission.getPhase() === PHASE_COMPLETE && flight.landingGrade) {
    const g = flight.landingGrade;
    const cw = 390;
    const ch = 158;
    const cx = width * 0.5 - cw * 0.5;
    const cy = height * 0.24;
    ctx.fillStyle = 'rgba(8, 16, 24, 0.88)';
    ctx.strokeStyle = '#56ff9b';
    ctx.lineWidth = 2.2;
    drawRoundRect(ctx, cx, cy, cw, ch, 12);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#56ff9b';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText(`${sortie.code} COMPLETE — LANDING GRADE ${g.grade}`, width * 0.5, cy + 32);
    ctx.fillStyle = '#edf5ff';
    ctx.font = '700 13px monospace';
    ctx.fillText(`TOUCHDOWN ${g.fpm} FPM · CENTERLINE ${g.centerlineErr}m · ALIGN ${g.alignErr}°`, width * 0.5, cy + 68);
    ctx.fillStyle = '#ffcf48';
    ctx.fillText(`SORTIE SCORE ${mission.getScore()} · FUEL REFILLED & HULL SERVICED`, width * 0.5, cy + 96);
    ctx.fillStyle = '#9be8ff';
    ctx.font = '700 13px "Segoe UI", sans-serif';
    ctx.fillText('Press N for Next Sortie  ·  Press R to Refly', width * 0.5, cy + 130);
  }

  // Clear Crash Telemetry Card
  if (flight.crashed) {
    const cw = 420;
    const ch = 126;
    const cx = width * 0.5 - cw * 0.5;
    const cy = height * 0.28;
    ctx.fillStyle = 'rgba(22, 10, 12, 0.88)';
    ctx.strokeStyle = '#ff4b45';
    ctx.lineWidth = 2.2;
    drawRoundRect(ctx, cx, cy, cw, ch, 12);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a52';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('AIRCRAFT LOSS — INCIDENT REPORT', width * 0.5, cy + 34);
    ctx.fillStyle = '#ffdede';
    ctx.font = '700 13px monospace';
    ctx.fillText(flight.crashReason, width * 0.5, cy + 68);
    ctx.fillStyle = '#ffcf48';
    ctx.font = '700 13px "Segoe UI", sans-serif';
    ctx.fillText('Press R to Restart Sortie Immediately', width * 0.5, cy + 100);
  }

  // Ultra-slim non-blocking bottom control bar (only in live play when toggle H is on)
  if (showControlsHint && !isCockpit && !flight.crashed) {
    const txt = 'W/S Pitch · A/D Roll · Q/E Yaw · Shift/Ctrl Thr · Space Drop · C Cockpit · F Flaps · G Gear · B Brake · R Reset';
    const bw = Math.min(width - 440, 740);
    if (bw > 320) {
      ctx.fillStyle = 'rgba(8, 14, 22, 0.54)';
      drawRoundRect(ctx, width * 0.5 - bw * 0.5, height - 36, bw, 22, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(220, 240, 250, 0.82)';
      ctx.font = '600 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, width * 0.5, height - 25);
    }
  }
  ctx.restore();
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');

  function render(cam, flight, fireSystem, mission, showControlsHint) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const papi = evaluatePapi(flight.pos);
    const isCockpit = cam.mode === CAM_COCKPIT;

    // World-space target diamond shines in both chase and cockpit cameras
    drawWorldTargetDiamond(ctx, w, h, cam, flight, mission);

    if (isCockpit) {
      drawCockpitOverlay(ctx, w, h, flight, mission, papi);
      drawSortieHeaderAndBanners(ctx, w, h, flight, fireSystem, mission, false, true);
    } else {
      drawHeadingTape(ctx, w, flight, mission.getSortie(), mission.getWaypoint());
      drawSideTapes(ctx, w, h, flight);
      drawChasePitchLadder(ctx, w, h, flight);
      drawTacticalMinimap(ctx, h, flight, fireSystem, mission);
      drawSystemsCluster(ctx, w, h, flight, fireSystem, mission, papi);
      drawSortieHeaderAndBanners(ctx, w, h, flight, fireSystem, mission, showControlsHint, false);
    }
  }

  return { render };
}
