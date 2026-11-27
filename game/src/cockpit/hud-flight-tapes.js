// Translucent flight HUD tapes, Canyon Tac-Map, backlit bottom chase mini-instrument strip,
// ATC radio callout, and non-blocking sortie/landing telemetry.

import { CAM_COCKPIT } from '../camera.js';
import { clamp, projectPoint, wrapAngleDeg } from '../math3d.js';
import { COLORS, PHASE_APPROACH, PHASE_COMPLETE, RUNWAY, UNITS } from '../missions/campaign-6-sorties.js';
import { lakeCenterX, lakeHalfWidth } from '../world/alpine-terrain.js';
import { LANDMARKS } from '../world/lakeside-town-bridge.js';
import { evaluatePapi } from '../world/runway-papi-ils.js';
import { drawCockpitOverlay } from './lit-analog-gauges.js';

const pnl = (c, x, y, w, h, r, fill, st, lw = 1.4) => {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (st) { c.strokeStyle = st; c.lineWidth = lw; c.stroke(); }
};
const txt = (c, s, x, y, col, f, al = 'left', bl = 'middle') => {
  c.fillStyle = col; c.font = f; c.textAlign = al; c.textBaseline = bl; c.fillText(s, x, y);
};
const bar = (c, x, y, w, h, f, col, r = 0) => {
  const fw = w * clamp(f, 0, 1);
  if (r) { pnl(c, x, y, w, h, r, '#162330'); pnl(c, x, y, fw, h, r, col); }
  else { c.fillStyle = '#1b2633'; c.fillRect(x, y, w, h); c.fillStyle = col; c.fillRect(x, y, fw, h); }
};
const ln = (c, x0, y0, x1, y1, st, lw = 1.5) => {
  c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
};

function drawHeadingTape(c, W, fl, sortie, wp, lastLdg) {
  const cx = W * 0.5, w = Math.min(440, W * 0.36), h = 44, y = 14, hdg = wrapAngleDeg(fl.heading * UNITS.radToDeg);
  c.save();
  pnl(c, cx - w * 0.5, y, w, h, 8, 'rgba(8,14,22,0.64)', COLORS.panelBorder);
  c.save(); c.beginPath(); c.rect(cx - w * 0.5 + 8, y, w - 16, h); c.clip();
  const px = 4.4, cards = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const lC = cx - w * 0.5 + 26, rC = cx + w * 0.5 - 26;
  for (let d = Math.floor((hdg - 55) / 5) * 5; d <= hdg + 55; d += 5) {
    const x = cx + (d - hdg) * px, n = wrapAngleDeg(d), maj = n % 15 === 0;
    ln(c, x, y + h - 4, x, y + h - (maj ? 14 : 9), maj ? COLORS.hudPrimary : COLORS.hudDim, maj ? 2 : 1.1);
    if (maj && x >= lC && x <= rC) txt(c, cards[n] ?? String(n).padStart(3, '0'), x, y + 6, cards[n] ? COLORS.hudAmber : COLORS.hudPrimary, '700 13px monospace', 'center', 'top');
  }
  if (wp) {
    let diff = wrapAngleDeg(Math.atan2(wp.pos[0] - fl.pos[0], -(wp.pos[2] - fl.pos[2])) * UNITS.radToDeg) - hdg;
    if (diff > 180) diff -= 360; if (diff < -180) diff += 360;
    const bx = clamp(cx + diff * px, cx - w * 0.5 + 14, cx + w * 0.5 - 14);
    c.fillStyle = wp.hudColor; c.beginPath(); c.moveTo(bx, y + h - 2); c.lineTo(bx - 7, y + h - 13); c.lineTo(bx + 7, y + h - 13); c.closePath(); c.fill();
  }
  c.restore();

  pnl(c, cx - 42, y + h - 3, 84, 26, 6, 'rgba(7,13,21,0.94)', COLORS.hudPrimary, 2);
  txt(c, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, cx, y + h + 10, '#fff', '800 16px monospace', 'center');

  const wKt = Math.round(Math.hypot(sortie.windX, sortie.windZ) * UNITS.msToKnots);
  const wDg = wrapAngleDeg(Math.atan2(-sortie.windX, sortie.windZ) * UNITS.radToDeg), wx = cx + w * 0.5 + 10;
  pnl(c, wx, y + 4, 114, 34, 7, 'rgba(8,14,22,0.70)', 'rgba(128,232,194,0.34)', 1.2);
  txt(c, 'WIND', wx + 8, y + 14, '#9fd8f0', '700 10px monospace');
  txt(c, `${String(Math.round(wDg)).padStart(3, '0')}° / ${wKt}KT`, wx + 8, y + 29, '#fff', '700 13px monospace');

  if (lastLdg) {
    const bw = Math.min(W - wx - 16, Math.max(240, lastLdg.length * 6.8 + 18)), bx = Math.min(wx, W - bw - 18);
    pnl(c, bx, y + 44, bw, 22, 6, 'rgba(8,14,24,0.78)', 'rgba(86,255,155,0.48)', 1.2);
    txt(c, lastLdg, bx + bw * 0.5, y + 55, '#8ef5c0', '700 10px monospace', 'center');
  }
  c.restore();
}

function drawSideTapes(c, W, H, fl) {
  const cy = H * 0.41, tH = Math.min(236, H * 0.36), tW = 88, lx = 24, rx = W - 24 - tW, pY = cy + tH * 0.5 + 10;
  const kts = fl.airspeed * UNITS.msToKnots, alt = Math.max(0, fl.pos[1] * UNITS.mToFeet);
  const agl = Math.max(0, Math.round(fl.altitudeAgl * UNITS.mToFeet)), vs = Math.round(fl.verticalSpeed * UNITS.msToFpm);

  c.save();
  pnl(c, lx, cy - tH * 0.5, tW, tH, 8, 'rgba(8,14,22,0.56)', COLORS.panelBorder);
  c.save(); c.beginPath(); c.rect(lx, cy - tH * 0.5 + 4, tW, tH - 8); c.clip();
  c.fillStyle = 'rgba(255,68,64,0.60)'; c.fillRect(lx + tW - 7, cy + (kts - fl.stallSpeedKts) * 3.2, 7, tH);
  for (let k = Math.max(0, Math.floor((kts - 50) / 10) * 10); k <= kts + 50; k += 10) {
    const ty = cy - (k - kts) * 3.2, maj = k % 20 === 0;
    ln(c, lx + tW - 4, ty, lx + tW - (maj ? 16 : 10), ty, maj ? COLORS.hudPrimary : COLORS.hudDim, maj ? 1.8 : 1.1);
    if (maj) txt(c, String(k), lx + tW - 20, ty, COLORS.hudPrimary, '700 13px monospace', 'right');
  }
  c.restore();
  pnl(c, lx - 4, cy - 23, tW + 10, 46, 7, fl.stalling ? 'rgba(175,22,22,0.94)' : 'rgba(7,13,21,0.94)', fl.stalling ? '#ff544f' : COLORS.hudPrimary, 2);
  txt(c, 'SPD', lx + 4, cy - 12, '#90c9b0', '700 10px monospace'); txt(c, 'KTS', lx + tW - 1, cy - 12, '#a4c8d8', '700 10px monospace', 'right');
  txt(c, String(Math.round(kts)), lx + tW - 1, cy + 9, '#fff', '800 22px monospace', 'right');

  pnl(c, lx, pY, tW, 56, 7, 'rgba(8,14,22,0.66)', COLORS.panelBorder, 1.2);
  txt(c, `THR ${Math.round(fl.throttle * 100)}%`, lx + 8, pY + 14, '#a4d6c4', '700 11px monospace');
  bar(c, lx + 8, pY + 20, tW - 16, 6, fl.throttle, COLORS.hudPrimary);
  txt(c, `FUEL ${Math.round(fl.fuel * 100)}%`, lx + 8, pY + 39, fl.fuel < 0.22 ? '#ff645e' : '#ffcf74', '700 11px monospace');
  bar(c, lx + 8, pY + 45, tW - 16, 6, fl.fuel, fl.fuel < 0.22 ? '#ff4f4b' : '#ffbe4f');

  pnl(c, rx, cy - tH * 0.5, tW, tH, 8, 'rgba(8,14,22,0.56)', COLORS.panelBorder);
  c.save(); c.beginPath(); c.rect(rx, cy - tH * 0.5 + 4, tW, tH - 8); c.clip();
  for (let a = Math.max(0, Math.floor((alt - 520) / 100) * 100); a <= alt + 520; a += 100) {
    const ty = cy - (a - alt) * 0.28, maj = a % 200 === 0;
    ln(c, rx + 4, ty, rx + (maj ? 16 : 10), ty, maj ? COLORS.hudPrimary : COLORS.hudDim, maj ? 1.8 : 1.1);
    if (maj) txt(c, String(a), rx + 20, ty, COLORS.hudPrimary, '700 13px monospace');
  }
  c.restore();
  pnl(c, rx - 6, cy - 23, tW + 10, 46, 7, 'rgba(7,13,21,0.94)', COLORS.hudPrimary, 2);
  txt(c, 'ALT', rx + 2, cy - 12, '#90c9b0', '700 10px monospace'); txt(c, 'FT', rx + tW - 1, cy - 12, '#a4c8d8', '700 10px monospace', 'right');
  txt(c, String(Math.round(alt)), rx + tW - 1, cy + 9, '#fff', '800 22px monospace', 'right');

  pnl(c, rx, pY, tW, 56, 7, 'rgba(8,14,22,0.66)', COLORS.panelBorder, 1.2);
  txt(c, `AGL ${agl}`, rx + 8, pY + 20, agl < 80 ? '#5ee6ff' : '#a4d6c4', '700 12px monospace');
  txt(c, `VS ${vs >= 0 ? '+' : ''}${vs}`, rx + 8, pY + 42, vs < -650 ? '#ff645e' : '#e4f7ff', '700 12px monospace');
  c.restore();
}

function drawPitchLadder(c, W, H, fl) {
  const cx = W * 0.5, cy = H * 0.43, ps = fl.pitch * UNITS.radToDeg * 4.6;
  c.save(); c.beginPath(); c.arc(cx, cy, 126, 0, Math.PI * 2); c.clip();
  c.translate(cx, cy); c.rotate(-fl.roll);
  ln(c, -98, ps, -34, ps, 'rgba(118,255,180,0.65)', 1.8); ln(c, 34, ps, 98, ps, 'rgba(118,255,180,0.65)', 1.8);
  for (const d of [-20, -10, 10, 20]) {
    const py = ps - d * 4.6;
    c.setLineDash(d < 0 ? [5, 4] : []);
    ln(c, -48, py, -24, py, 'rgba(118,255,180,0.65)', 1.8); ln(c, 24, py, 48, py, 'rgba(118,255,180,0.65)', 1.8);
    c.setLineDash([]);
    txt(c, String(d), -53, py, 'rgba(118,255,180,0.85)', '700 11px monospace', 'right');
    txt(c, String(d), 53, py, 'rgba(118,255,180,0.85)', '700 11px monospace');
  }
  c.restore();
  c.strokeStyle = 'rgba(118,255,180,0.85)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(cx - 18, cy); c.lineTo(cx - 7, cy); c.lineTo(cx, cy + 6); c.lineTo(cx + 7, cy); c.lineTo(cx + 18, cy); c.stroke();
}

function drawMinimap(c, H, fl, fire, mission) {
  const sz = 164, x0 = 22, y0 = H - sz - 20, cx = x0 + sz * 0.5, cy = y0 + sz * 0.5, sc = sz / 2850;
  const toM = (wx, wz) => [cx + wx * sc, cy + wz * sc];
  c.save();
  pnl(c, x0, y0, sz, sz, 12, 'rgba(8,15,23,0.74)', COLORS.panelBorder, 1.6);
  c.save(); c.beginPath(); c.roundRect(x0 + 2, y0 + 2, sz - 4, sz - 4, 10); c.clip();
  c.strokeStyle = 'rgba(118,255,180,0.14)'; c.lineWidth = 1;
  for (const r of [34, 68]) { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); }

  c.fillStyle = 'rgba(42,178,212,0.45)'; c.beginPath();
  for (let z = -1250; z <= 1250; z += 100) { const [mx, my] = toM(lakeCenterX(z) - lakeHalfWidth(z), z); z === -1250 ? c.moveTo(mx, my) : c.lineTo(mx, my); }
  for (let z = 1250; z >= -1250; z -= 100) { const [mx, my] = toM(lakeCenterX(z) + lakeHalfWidth(z), z); c.lineTo(mx, my); }
  c.closePath(); c.fill();

  const [rx, ry] = toM(RUNWAY.centerX, RUNWAY.centerZ), [bx, by] = toM(lakeCenterX(LANDMARKS.bridgeZ), LANDMARKS.bridgeZ), [vx, vy] = toM(LANDMARKS.village.x - 45, LANDMARKS.village.z);
  c.fillStyle = '#56ff9b'; c.fillRect(rx - 3, ry - RUNWAY.length * sc * 0.5, 6, RUNWAY.length * sc);
  ln(c, bx - 15, by, bx + 15, by, '#ff7252', 2.2);
  c.fillStyle = '#ffcf5c'; c.fillRect(vx - 3.5, vy - 3.5, 7, 7);

  for (const sec of fire.sectors) {
    const [fx, fy] = toM(sec.x, sec.z);
    if (sec.contained) { c.fillStyle = 'rgba(120,255,175,0.35)'; c.beginPath(); c.arc(fx, fy, 6, 0, Math.PI * 2); c.fill(); }
    else {
      c.fillStyle = 'rgba(255,92,24,0.38)'; c.beginPath(); c.arc(fx, fy, Math.max(8, sec.radius * sc), 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ff5e1f'; c.beginPath(); c.arc(fx, fy, 4.5, 0, Math.PI * 2); c.fill();
    }
  }
  const [px, py] = toM(fl.pos[0], fl.pos[2]), wp = mission.getWaypoint();
  if (wp) { const [wx, wy] = toM(wp.pos[0], wp.pos[2]); c.setLineDash([4, 4]); ln(c, px, py, wx, wy, wp.hudColor, 1.4); c.setLineDash([]); }
  c.save(); c.translate(px, py); c.rotate(fl.heading);
  c.fillStyle = '#ffdf38'; c.strokeStyle = '#11161d'; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill(); c.stroke();
  c.restore(); c.restore();
  txt(c, 'CANYON TAC-MAP · N↑', x0 + 10, y0 + 14, '#8ef5c0', '700 10px monospace');
  c.restore();
}

function drawMiniStrip(c, W, H, fl) {
  const sw = 476, sh = 74, x0 = Math.round(W * 0.5 - sw * 0.5), y0 = H - sh - 18;
  if (W < 940) return;
  c.save();
  const bg = c.createLinearGradient(x0, y0, x0, y0 + sh);
  bg.addColorStop(0, 'rgba(18,25,36,0.88)'); bg.addColorStop(1, 'rgba(7,11,18,0.92)');
  pnl(c, x0, y0, sw, sh, 11, bg, 'rgba(255,194,96,0.48)', 1.5);

  // Backlit Artificial Horizon
  const ahX = x0 + 44, ahY = y0 + sh * 0.5, ahR = 28;
  c.save(); c.beginPath(); c.arc(ahX, ahY, ahR + 3, 0, Math.PI * 2); c.fillStyle = '#252e3a'; c.fill(); c.strokeStyle = 'rgba(255,190,90,0.58)'; c.lineWidth = 1.4; c.stroke();
  c.beginPath(); c.arc(ahX, ahY, ahR, 0, Math.PI * 2); c.clip(); c.translate(ahX, ahY); c.rotate(-fl.roll);
  const ps = clamp(fl.pitch * UNITS.radToDeg, -28, 28) * 0.95;
  c.fillStyle = '#2379c4'; c.fillRect(-40, -52 + ps, 80, 52); c.fillStyle = '#8b5122'; c.fillRect(-40, ps, 80, 52);
  ln(c, -36, ps, 36, ps, '#fff', 1.6); c.restore();
  c.strokeStyle = '#ff9824'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(ahX - 14, ahY); c.lineTo(ahX - 5, ahY); c.lineTo(ahX - 5, ahY + 4); c.moveTo(ahX + 14, ahY); c.lineTo(ahX + 5, ahY); c.lineTo(ahX + 5, ahY + 4); c.stroke();

  // Backlit RPM Dial
  const rx = x0 + 114, ry = y0 + sh * 0.5, rr = 26, a0 = Math.PI * 0.78, arc = Math.PI * 1.44, na = a0 + arc * clamp(fl.rpm, 0, 1);
  c.fillStyle = '#0c121a'; c.beginPath(); c.arc(rx, ry, rr, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(255,190,90,0.48)'; c.lineWidth = 1.4; c.stroke();
  c.strokeStyle = '#243140'; c.lineWidth = 4; c.beginPath(); c.arc(rx, ry, rr - 5, a0, a0 + arc); c.stroke();
  c.strokeStyle = fl.rpm > 0.88 ? '#ffae38' : '#58ff9c'; c.beginPath(); c.arc(rx, ry, rr - 5, a0, na); c.stroke();
  ln(c, rx, ry, rx + Math.cos(na) * (rr - 7), ry + Math.sin(na) * (rr - 7), '#ff9038', 2.2);
  txt(c, String(Math.round(fl.rpm * 100)), rx, ry + 11, '#dff5ff', '800 11px monospace', 'center');
  txt(c, 'RPM', rx, ry - 9, '#8cb4c9', '700 8px monospace', 'center');

  ln(c, x0 + 152, y0 + 10, x0 + 152, y0 + sh - 10, 'rgba(130,185,205,0.24)', 1);
  ln(c, x0 + 308, y0 + 10, x0 + 308, y0 + sh - 10, 'rgba(130,185,205,0.24)', 1);
  const mx = x0 + 164;
  txt(c, 'PAYLOAD MASS', mx, y0 + 18, '#66eeff', '700 10px monospace');
  txt(c, `${fl.payloadKg.toLocaleString('en-US')} KG`, mx, y0 + 37, '#fff', '800 16px monospace');
  txt(c, `STALL VS0 ${fl.stallSpeedKts} KT`, mx, y0 + 57, fl.stalling ? '#ff544f' : '#ffcf66', '700 11px monospace');

  const bx = x0 + 320, bw = 142;
  const mtr = (lbl, f, yr, col, v) => { txt(c, lbl, bx, yr, '#9ec4d6', '700 10px monospace'); txt(c, v, bx + bw, yr, '#fff', '700 10px monospace', 'right'); bar(c, bx, yr + 6, bw, 5, f, col, 2.5); };
  mtr('FUEL', fl.fuel, y0 + 15, fl.fuel < 0.22 ? '#ff4f4b' : '#ffbe4f', `${Math.round(fl.fuel * 100)}%`);
  mtr('HULL', fl.hull, y0 + 36, fl.hull < 0.45 ? '#ff524f' : '#58ff9c', `${Math.round(fl.hull * 100)}%`);
  mtr('HEAT', Math.max(0.12, fl.heat), y0 + 57, fl.heat > 0.35 ? '#ff4e26' : fl.heat > 0.08 ? '#ffaa38' : '#5ee6ff', fl.heat > 0.35 ? 'HIGH' : fl.heat > 0.08 ? 'WARM' : 'NORM');
  c.restore();
}

function drawSystems(c, W, H, fl, fire, mission, papi) {
  const w = 248, h = 148, x = W - w - 22, y = H - h - 20, F12 = '700 12px monospace';
  c.save();
  pnl(c, x, y, w, h, 12, 'rgba(8,15,23,0.74)', COLORS.panelBorder, 1.6);
  const cPct = Math.round(fire.getContainment() * 100), wPct = Math.round(fl.water * 100), lts = Math.round(fl.water * 6100);
  txt(c, fl.scooping ? 'SCOOPING TANK' : fl.dropping ? 'DROPPING RETARDANT' : 'WATER TANK', x + 14, y + 24, fl.dropping ? '#ff645e' : '#66eeff', F12);
  txt(c, `${wPct}% (${lts}L)`, x + w - 14, y + 24, '#fff', F12, 'right');
  bar(c, x + 14, y + 32, w - 28, 14, fl.water, fl.dropping ? '#ff4c42' : '#35e4ff', 4);
  txt(c, 'FIRE CONTAINMENT', x + 14, y + 66, cPct >= 100 ? '#56ff9b' : '#ffbe4f', F12);
  txt(c, `${cPct}%`, x + w - 14, y + 66, '#fff', F12, 'right');
  bar(c, x + 14, y + 74, w - 28, 14, fire.getContainment(), cPct >= 100 ? '#4bff95' : '#ff8c2b', 4);
  const py = y + 104;
  for (const [px, pw, s, on, col] of [
    [x + 14, 68, fl.gearPos > 0.5 ? 'GEAR DN' : 'GEAR UP', fl.gearPos > 0.5, '#52ff96'],
    [x + 88, 72, fl.flapsPos > 0.5 ? 'FLAP LND' : 'FLAP UP', fl.flapsPos > 0.5, '#ffbe4f'],
    [x + 166, 68, `HULL ${Math.round(fl.hull * 100)}%`, fl.hull < 0.45, '#ff544f'],
  ]) {
    pnl(c, px, py, pw, 28, 6, on ? col : 'rgba(26,36,48,0.85)', on ? '#fff' : 'rgba(130,175,200,0.35)', 1);
    txt(c, s, px + pw * 0.5, py + 14, on ? '#081016' : '#c0d4e6', '800 11px monospace', 'center');
  }

  if (mission.getPhase() === PHASE_APPROACH && papi.active) {
    const pY = y - 42;
    pnl(c, x, pY, w, 34, 8, 'rgba(8,15,23,0.82)', 'rgba(86,255,155,0.55)');
    txt(c, `PAPI ${papi.angleDeg.toFixed(1)}°`, x + 12, pY + 17, '#92f8be', '700 11px monospace');
    for (let i = 0; i < 4; i += 1) {
      c.fillStyle = papi.lights[i] === 'white' ? '#fffbe2' : '#ff2e28';
      c.beginPath(); c.arc(x + 132 + i * 26, pY + 17, 7, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 1; c.stroke();
    }
  }
  c.restore();
}

function drawTargetDiamond(c, W, H, cam, fl, mission) {
  const wp = mission.getWaypoint();
  if (!wp) return;
  const p = projectPoint(wp.pos, cam.viewProj, W, H);
  if (!p.visible || !p.inFrame) return;
  const nm = (Math.hypot(wp.pos[0] - fl.pos[0], wp.pos[2] - fl.pos[2]) / 1852).toFixed(2);
  const ty = cam.mode === CAM_COCKPIT ? 26 : -28;
  c.save(); c.translate(p.x, p.y); c.strokeStyle = wp.hudColor; c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(0, -14); c.lineTo(14, 0); c.lineTo(0, 14); c.lineTo(-14, 0); c.closePath(); c.stroke();
  pnl(c, -64, ty - 10, 128, 20, 5, 'rgba(8,14,22,0.78)');
  txt(c, `${wp.shortLabel} · ${nm} NM`, 0, ty, wp.hudColor, '800 11px monospace', 'center');
  c.restore();
}

function drawHeaders(c, W, H, fl, fire, mission, showCtrl, isCk) {
  const sortie = mission.getSortie(), wp = mission.getWaypoint();
  c.save();
  pnl(c, 22, 14, 304, 54, 9, 'rgba(8,14,22,0.70)', COLORS.panelBorder);
  txt(c, `EMBERWING EW-415  ·  ${sortie.code}`, 34, 31, '#ffcf48', '800 13px "Segoe UI", sans-serif');
  txt(c, wp ? wp.label : sortie.name.toUpperCase(), 34, 51, wp ? wp.hudColor : '#e6f5ff', '700 11px monospace');

  const hit = fire.getHitBanner();
  let aTxt = '', aCol = '#76ffb4';
  if (fl.stalling) { aTxt = 'STALL WARNING — LOWER NOSE & ADD THROTTLE'; aCol = '#ff4440'; }
  else if (fl.heat > 0.35) { aTxt = 'EXTREME FIRE HEAT — CLIMB OUT OF PLUME'; aCol = '#ff7224'; }
  else if (fl.scooping) { aTxt = `SCOOPING EMERALD LAKE · TANK ${Math.round(fl.water * 100)}%`; aCol = '#4aeaff'; }
  else if (fl.dropping) { aTxt = `RETARDANT SALVO ACTIVE · ${Math.round(fl.water * 100)}% REMAINING`; aCol = '#ff5a52'; }
  else if (hit.timer > 0) { aTxt = hit.text; aCol = '#66ff9e'; }

  let ny = isCk ? 70 : 88;
  if (aTxt) {
    const bw = Math.min(460, aTxt.length * 9.5 + 36);
    pnl(c, W * 0.5 - bw * 0.5, ny, bw, 28, 7, 'rgba(9,14,22,0.82)', aCol, 1.8);
    txt(c, aTxt, W * 0.5, ny + 14, aCol, '800 13px monospace', 'center');
    ny += 34;
  }

  const radio = mission.getRadioCallout();
  if (!isCk && radio && (fl.scooping || radio.startsWith('OPS:'))) {
    const rw = Math.min(480, radio.length * 7.6 + 26);
    pnl(c, W * 0.5 - rw * 0.5, ny, rw, 22, 6, 'rgba(8,15,24,0.78)', 'rgba(94,230,255,0.45)', 1.2);
    txt(c, radio, W * 0.5, ny + 11.5, '#92f4ff', '700 11px monospace', 'center');
  }

  if (mission.getPhase() === PHASE_COMPLETE && fl.landingGrade) {
    const g = fl.landingGrade, cw = 390, ch = 154, cx = W * 0.5 - cw * 0.5, cy = H * 0.24;
    pnl(c, cx, cy, cw, ch, 12, 'rgba(8,16,24,0.88)', '#56ff9b', 2.2);
    txt(c, `${sortie.code} COMPLETE — LANDING GRADE ${g.grade}`, W * 0.5, cy + 32, '#56ff9b', '800 18px "Segoe UI", sans-serif', 'center');
    txt(c, `TOUCHDOWN ${g.fpm} FPM · CENTERLINE ${g.centerlineErr}m · ALIGN ${g.alignErr}°`, W * 0.5, cy + 68, '#edf5ff', '700 13px monospace', 'center');
    txt(c, `SORTIE SCORE ${mission.getScore()} · FUEL REFILLED & HULL SERVICED`, W * 0.5, cy + 96, '#ffcf48', '700 13px monospace', 'center');
    txt(c, 'Press N for Next Sortie  ·  Press R to Refly', W * 0.5, cy + 128, '#9be8ff', '700 13px "Segoe UI", sans-serif', 'center');
  } else if (fl.crashed) {
    const cw = 420, ch = 124, cx = W * 0.5 - cw * 0.5, cy = H * 0.28;
    pnl(c, cx, cy, cw, ch, 12, 'rgba(22,10,12,0.88)', '#ff4b45', 2.2);
    txt(c, 'AIRCRAFT LOSS — INCIDENT REPORT', W * 0.5, cy + 34, '#ff5a52', '800 18px "Segoe UI", sans-serif', 'center');
    txt(c, fl.crashReason, W * 0.5, cy + 68, '#ffdede', '700 13px monospace', 'center');
    txt(c, 'Press R to Restart Sortie Immediately', W * 0.5, cy + 98, '#ffcf48', '700 13px "Segoe UI", sans-serif', 'center');
  }

  if (showCtrl && !isCk && !fl.crashed) {
    const bw = Math.min(W - 440, 740);
    if (bw > 320) {
      pnl(c, W * 0.5 - bw * 0.5, H - 118, bw, 20, 5, 'rgba(8,14,22,0.56)');
      txt(c, 'W/S Pitch · A/D Roll · Q/E Yaw · Shift/Ctrl Thr · Space Drop · C Cockpit · F Flaps · G Gear · B Brake · 1-6 Sortie', W * 0.5, H - 108, 'rgba(220,240,250,0.82)', '600 11px monospace', 'center');
    }
  }
  c.restore();
}

export function createHud(canvas) {
  const c = canvas.getContext('2d');
  return {
    render(cam, fl, fire, mission, showCtrl) {
      const W = canvas.width, H = canvas.height, papi = evaluatePapi(fl.pos), isCk = cam.mode === CAM_COCKPIT;
      c.clearRect(0, 0, W, H);
      drawTargetDiamond(c, W, H, cam, fl, mission);
      if (isCk) {
        drawCockpitOverlay(c, W, H, fl, mission, papi);
        drawHeaders(c, W, H, fl, fire, mission, false, true);
      } else {
        drawHeadingTape(c, W, fl, mission.getSortie(), mission.getWaypoint(), mission.getLastLandingBadge());
        drawSideTapes(c, W, H, fl);
        drawPitchLadder(c, W, H, fl);
        drawMinimap(c, H, fl, fire, mission);
        drawMiniStrip(c, W, H, fl);
        drawSystems(c, W, H, fl, fire, mission, papi);
        drawHeaders(c, W, H, fl, fire, mission, showCtrl, false);
      }
    },
  };
}
