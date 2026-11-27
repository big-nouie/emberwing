// First-person EW-415 lit cockpit overlay: canopy struts, collimated HUD glass combiner with
// live G-load & payload telemetry, ATC radio strip, and 5 beveled backlit analog flight dials.

import { clamp, wrapAngleDeg } from '../math3d.js';
import { COLORS, UNITS } from '../missions/campaign-6-sorties.js';

const SANS = '"Segoe UI",sans-serif';
const ndl = (c, cx, cy, a, r0, r1, col, lw, hub = 0) => {
  c.strokeStyle = col; c.lineWidth = lw;
  c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke();
  if (hub) { c.fillStyle = '#cfd8e4'; c.beginPath(); c.arc(cx, cy, hub, 0, Math.PI * 2); c.fill(); }
};
const dig = (c, x, y, w, h, s, sz) => {
  c.fillStyle = '#05080d'; c.fillRect(x, y, w, h); c.strokeStyle = '#ffbe4f'; c.lineWidth = 1.1; c.strokeRect(x, y, w, h);
  c.fillStyle = '#7effbc'; c.font = `700 ${sz}px monospace`; c.fillText(s, x + w * 0.5, y + h * 0.52);
};

function bezel(c, cx, cy, r) {
  c.save();
  const out = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  out.addColorStop(0, '#3a424e'); out.addColorStop(0.5, '#1a2028'); out.addColorStop(1, '#0b0e13');
  c.fillStyle = out; c.beginPath(); c.arc(cx, cy, r + 5, 0, Math.PI * 2); c.fill();
  const sc = r * 0.84; c.fillStyle = '#535e6d';
  for (const [sx, sy] of [[-sc, -sc], [sc, -sc], [-sc, sc], [sc, sc]]) { c.beginPath(); c.arc(cx + sx, cy + sy, 2.2, 0, Math.PI * 2); c.fill(); }
  const fc = c.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
  fc.addColorStop(0, '#17202b'); fc.addColorStop(0.75, '#0d131a'); fc.addColorStop(1, '#080b10');
  c.fillStyle = fc; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,186,86,0.34)'; c.lineWidth = 1.5; c.stroke();
  c.restore();
}

function glass(c, cx, cy, r) {
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
  const g = c.createLinearGradient(cx - r, cy - r, cx + r * 0.3, cy + r * 0.2);
  g.addColorStop(0, 'rgba(255,224,178,0.16)'); g.addColorStop(0.45, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 1.15); c.restore();
}

function drawAirspeed(c, cx, cy, r, kts) {
  bezel(c, cx, cy, r); c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  const aOf = (k) => -Math.PI * 1.25 + clamp((k - 40) / 180, 0, 1.04) * Math.PI * 1.65;
  for (const [a, b, col, lw] of [[50, 95, '#d6eeff', 3.5], [68, 165, '#46e288', 4], [165, 200, '#ffba42', 4], [200, 220, '#ff4848', 4.5]]) {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(cx, cy, r * 0.84, aOf(a), aOf(b)); c.stroke();
  }
  c.fillStyle = '#ffe9bd'; c.font = `700 ${Math.round(r * 0.18)}px ${SANS}`;
  for (let k = 40; k <= 220; k += 20) {
    const a = aOf(k), maj = k % 40 === 0;
    ndl(c, cx, cy, a, r * (maj ? 0.72 : 0.77), r * 0.90, maj ? '#fff0cf' : 'rgba(255,233,189,0.55)', maj ? 2 : 1.1);
    if (maj) c.fillText(String(k), cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58);
  }
  c.fillStyle = '#8cb4c9'; c.font = `700 ${Math.round(r * 0.14)}px ${SANS}`; c.fillText('KNOTS', cx, cy - r * 0.28);
  dig(c, cx - r * 0.29, cy + r * 0.24, r * 0.58, r * 0.24, String(Math.round(kts)).padStart(3, '0'), Math.round(r * 0.20));
  ndl(c, cx, cy, aOf(kts), -r * 0.18, r * 0.80, '#ff8b3d', 3, r * 0.10);
  c.restore(); glass(c, cx, cy, r);
}

function drawAttitude(c, cx, cy, r, pitch, roll) {
  bezel(c, cx, cy, r); c.save(); c.beginPath(); c.arc(cx, cy, r - 2, 0, Math.PI * 2); c.clip();
  c.translate(cx, cy); c.rotate(-roll);
  const py0 = clamp(pitch * UNITS.radToDeg, -32, 32) * (r / 26);
  const sky = c.createLinearGradient(0, -r * 1.6 + py0, 0, py0); sky.addColorStop(0, '#134e8c'); sky.addColorStop(1, '#3996d8');
  c.fillStyle = sky; c.fillRect(-r * 1.8, -r * 2.2 + py0, r * 3.6, r * 2.2);
  const gnd = c.createLinearGradient(0, py0, 0, r * 1.8 + py0); gnd.addColorStop(0, '#8d5324'); gnd.addColorStop(1, '#3e210e');
  c.fillStyle = gnd; c.fillRect(-r * 1.8, py0, r * 3.6, r * 2.2);
  c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-r * 1.5, py0); c.lineTo(r * 1.5, py0); c.stroke();
  c.lineWidth = 1.4; c.strokeStyle = 'rgba(255,255,255,0.85)';
  for (const d of [-20, -10, -5, 5, 10, 20]) { const py = py0 - d * (r / 26), hw = Math.abs(d) % 10 === 0 ? r * 0.34 : r * 0.18; c.beginPath(); c.moveTo(-hw, py); c.lineTo(hw, py); c.stroke(); }
  c.restore();
  c.save(); c.translate(cx, cy);
  for (const d of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) ndl(c, 0, 0, -Math.PI * 0.5 + d * UNITS.degToRad, r * 0.80, r * 0.94, d === 0 ? '#ffae3b' : '#eef4ff', d === 0 ? 2.6 : 1.4);
  c.strokeStyle = '#ff9224'; c.lineWidth = 3.4;
  c.beginPath(); c.moveTo(-r * 0.44, 0); c.lineTo(-r * 0.14, 0); c.lineTo(-r * 0.14, r * 0.10); c.moveTo(r * 0.44, 0); c.lineTo(r * 0.14, 0); c.lineTo(r * 0.14, r * 0.10); c.stroke();
  c.fillStyle = '#ff9224'; c.beginPath(); c.arc(0, 0, 3.6, 0, Math.PI * 2); c.fill();
  c.restore(); glass(c, cx, cy, r);
}

function drawAltimeter(c, cx, cy, r, ft) {
  bezel(c, cx, cy, r); c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#ffe9bd'; c.font = `700 ${Math.round(r * 0.19)}px ${SANS}`;
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI * 0.5 + (i / 10) * Math.PI * 2;
    ndl(c, cx, cy, a, r * 0.77, r * 0.91, '#fff0cf', 2); c.fillText(String(i), cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64);
  }
  c.fillStyle = '#8cb4c9'; c.font = `700 ${Math.round(r * 0.14)}px ${SANS}`; c.fillText('ALT FT', cx, cy - r * 0.28);
  dig(c, cx - r * 0.34, cy + r * 0.14, r * 0.68, r * 0.24, String(Math.max(0, Math.round(ft))).padStart(4, '0'), Math.round(r * 0.20));
  ndl(c, cx, cy, -Math.PI * 0.5 + ((ft / 10000) % 1) * Math.PI * 2, 0, r * 0.50, '#d4e2f4', 4.2);
  ndl(c, cx, cy, -Math.PI * 0.5 + ((ft / 1000) % 1) * Math.PI * 2, -r * 0.18, r * 0.82, '#fff', 2.4, r * 0.10);
  c.restore(); glass(c, cx, cy, r);
}

function drawHsi(c, cx, cy, r, hdg, brg, col) {
  bezel(c, cx, cy, r); c.save(); c.translate(cx, cy);
  c.save(); c.rotate(-hdg * UNITS.degToRad);
  const lb = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  c.font = `700 ${Math.round(r * 0.20)}px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 15) {
    const a = -Math.PI * 0.5 + d * UNITS.degToRad, card = d % 90 === 0, maj = d % 30 === 0;
    ndl(c, 0, 0, a, r * (maj ? 0.72 : 0.80), r * 0.90, card ? '#ffbe4f' : 'rgba(255,240,210,0.65)', maj ? 1.8 : 1);
    if (card) { c.fillStyle = d === 0 ? '#ff6a4f' : '#ffe9bd'; c.fillText(lb[d], Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56); }
  }
  if (brg !== null) {
    const ba = -Math.PI * 0.5 + brg * UNITS.degToRad;
    ndl(c, 0, 0, ba, -r * 0.45, r * 0.76, col, 2.6); c.fillStyle = col; c.beginPath(); c.arc(Math.cos(ba) * r * 0.84, Math.sin(ba) * r * 0.84, 4.2, 0, Math.PI * 2); c.fill();
  }
  c.restore();
  c.fillStyle = '#ffaa32'; c.beginPath(); c.moveTo(0, -r * 0.95); c.lineTo(-5, -r * 0.80); c.lineTo(5, -r * 0.80); c.closePath(); c.fill();
  c.strokeStyle = '#ffca4d'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(0, -r * 0.24); c.lineTo(0, r * 0.24); c.moveTo(-r * 0.26, 0); c.lineTo(r * 0.26, 0); c.moveTo(-r * 0.11, r * 0.18); c.lineTo(r * 0.11, r * 0.18); c.stroke();
  c.restore(); glass(c, cx, cy, r);
}

function drawVsi(c, cx, cy, r, fpm) {
  bezel(c, cx, cy, r); c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#8cb4c9'; c.font = `700 ${Math.round(r * 0.16)}px ${SANS}`;
  c.fillText('VSI', cx + r * 0.18, cy - r * 0.18); c.fillText('FPM', cx + r * 0.18, cy + r * 0.18);
  c.font = `700 ${Math.round(r * 0.20)}px ${SANS}`;
  for (const v of [-2, -1, 0, 1, 2]) {
    const a = Math.PI + (v / 2) * (Math.PI * 0.78);
    ndl(c, cx, cy, a, r * 0.72, r * 0.90, '#fff0cf', 1.8); c.fillStyle = '#ffe9bd'; c.fillText(String(Math.abs(v)), cx + Math.cos(a) * r * 0.56, cy + Math.sin(a) * r * 0.56);
  }
  const cv = clamp(fpm / 2000, -1, 1);
  ndl(c, cx, cy, Math.PI + cv * (Math.PI * 0.78), 0, r * 0.80, cv < -0.55 ? '#ff544f' : '#7effbc', 2.6, r * 0.10);
  c.restore(); glass(c, cx, cy, r);
}

export function drawCockpitOverlay(c, W, H, fl, mission, papi) {
  c.save();
  const dTop = H * 0.70, cx = W * 0.5, hdg = wrapAngleDeg(fl.heading * UNITS.radToDeg);
  const kts = fl.airspeed * UNITS.msToKnots, alt = Math.max(0, fl.pos[1] * UNITS.mToFeet);

  // Canopy bow, A-pillars, standby compass & ATC radio callout
  c.fillStyle = '#12161e'; c.strokeStyle = '#2d3746'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, H * 0.085); c.quadraticCurveTo(cx, H * 0.032, 0, H * 0.085); c.closePath(); c.fill(); c.stroke();
  const pw = Math.max(24, W * 0.024);
  for (const [tx, bx] of [[W * 0.21, W * 0.11], [W * 0.79, W * 0.89]]) {
    c.beginPath(); c.moveTo(tx - pw * 0.5, H * 0.04); c.lineTo(tx + pw * 0.5, H * 0.04); c.lineTo(bx + pw * 0.72, dTop + 26); c.lineTo(bx - pw * 0.72, dTop + 26); c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = '#171d27'; c.fillRect(cx - 54, 4, 108, 28); c.strokeStyle = '#3a4657'; c.strokeRect(cx - 54, 4, 108, 28);
  c.fillStyle = '#ffbe4f'; c.font = '700 15px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(`MAG ${String(Math.round(hdg)).padStart(3, '0')}°`, cx, 18);

  const radio = mission.getRadioCallout();
  if (radio) {
    const rw = Math.min(440, radio.length * 7.8 + 26);
    c.fillStyle = 'rgba(10,16,24,0.76)'; c.beginPath(); c.roundRect(cx - rw * 0.5, 42, rw, 22, 6); c.fill();
    c.strokeStyle = 'rgba(118,255,180,0.40)'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#8ef5c4'; c.font = '700 11px monospace'; c.fillText(radio, cx, 53.5);
  }

  // Collimated HUD Glass Combiner
  const hW = Math.min(430, W * 0.35), hH = Math.min(280, H * 0.39), hX = cx - hW * 0.5, hY = dTop - hH - 12, hCy = hY + hH * 0.54;
  c.save();
  const gls = c.createLinearGradient(hX, hY, hX, hY + hH);
  gls.addColorStop(0, 'rgba(12,44,34,0.32)'); gls.addColorStop(1, 'rgba(10,36,28,0.44)');
  c.fillStyle = gls; c.beginPath(); c.roundRect(hX, hY, hW, hH, 16); c.fill();
  c.strokeStyle = 'rgba(120,255,192,0.42)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#1c232e'; c.fillRect(hX + 26, hY + hH, 14, 18); c.fillRect(hX + hW - 40, hY + hH, 14, 18);
  c.beginPath(); c.roundRect(hX + 4, hY + 4, hW - 8, hH - 8, 12); c.clip();

  c.save(); c.beginPath(); c.rect(hX + 8, hY + 36, hW - 16, hH - 68); c.clip();
  c.translate(cx, hCy); c.rotate(-fl.roll);
  const ps = fl.pitch * UNITS.radToDeg * 5;
  c.strokeStyle = COLORS.hudPrimary; c.fillStyle = COLORS.hudPrimary; c.shadowColor = 'rgba(84,255,168,0.75)'; c.shadowBlur = 8; c.lineWidth = 2.1;
  c.beginPath(); c.moveTo(-115, ps); c.lineTo(-26, ps); c.moveTo(26, ps); c.lineTo(115, ps); c.stroke();
  c.font = '700 12px monospace'; c.textBaseline = 'middle';
  for (const d of [-20, -10, -5, 5, 10, 20]) {
    const py = ps - d * 5, w = Math.abs(d) % 10 === 0 ? 50 : 28;
    c.setLineDash(d < 0 ? [6, 4] : []); c.beginPath(); c.moveTo(-w, py); c.lineTo(-18, py); c.moveTo(18, py); c.lineTo(w, py); c.stroke(); c.setLineDash([]);
    if (Math.abs(d) % 10 === 0) { c.textAlign = 'right'; c.fillText(String(d), -w - 6, py); c.textAlign = 'left'; c.fillText(String(d), w + 6, py); }
  }
  c.restore();

  c.save();
  c.strokeStyle = COLORS.hudPrimary; c.fillStyle = COLORS.hudPrimary; c.shadowColor = 'rgba(4,16,12,0.95)'; c.shadowBlur = 5; c.lineWidth = 2.4;
  c.beginPath(); c.arc(cx, hCy, 8, 0, Math.PI * 2); c.moveTo(cx - 24, hCy); c.lineTo(cx - 8, hCy); c.moveTo(cx + 8, hCy); c.lineTo(cx + 24, hCy); c.moveTo(cx, hCy - 8); c.lineTo(cx, hCy - 18); c.stroke();
  c.font = '700 16px monospace'; c.textAlign = 'center'; c.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, cx, hY + 22);
  c.textAlign = 'left'; c.fillText(`SPD ${Math.round(kts)} KT`, hX + 14, hCy - 18);
  c.font = '700 12px monospace'; c.fillText(`AOA ${fl.aoaDeg.toFixed(1)}°`, hX + 14, hCy + 4); c.fillText(`G-LD ${fl.gForce.toFixed(1)}G`, hX + 14, hCy + 22);
  c.textAlign = 'right'; c.font = '700 16px monospace'; c.fillText(`ALT ${Math.round(alt)} FT`, hX + hW - 14, hCy - 18);
  c.font = '700 12px monospace'; c.fillText(`AGL ${Math.round(fl.altitudeAgl * UNITS.mToFeet)} FT`, hX + hW - 14, hCy + 4); c.fillText(`THR ${Math.round(fl.throttle * 100)}%`, hX + hW - 14, hCy + 22);
  c.fillStyle = 'rgba(8,20,16,0.68)'; c.fillRect(hX + 36, hY + hH - 24, hW - 72, 18);
  c.textAlign = 'center'; c.fillStyle = '#8effc6'; c.fillText(`SALVO RDY · ${fl.payloadKg} KG · VS0 ${fl.stallSpeedKts} KT`, cx, hY + hH - 14);
  c.restore(); c.restore();

  // Dashboard Coaming & 5 Backlit Analog Flight Dials
  const dG = c.createLinearGradient(0, dTop - 10, 0, H); dG.addColorStop(0, '#2a313c'); dG.addColorStop(0.06, '#151a22'); dG.addColorStop(1, '#090c11');
  c.fillStyle = dG; c.beginPath(); c.moveTo(0, dTop + 22); c.lineTo(W * 0.14, dTop); c.lineTo(W * 0.86, dTop); c.lineTo(W, dTop + 22); c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,190,118,0.32)'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(0, dTop + 22); c.lineTo(W * 0.14, dTop); c.lineTo(W * 0.86, dTop); c.lineTo(W, dTop + 22); c.stroke();

  const pH = H - dTop, r = clamp(Math.min(pH * 0.37, W * 0.056), 44, 76), dY = dTop + pH * 0.56, sp = r * 2.32;
  const wp = mission.getWaypoint(), brg = wp ? wrapAngleDeg(Math.atan2(wp.pos[0] - fl.pos[0], -(wp.pos[2] - fl.pos[2])) * UNITS.radToDeg) : null;
  drawAirspeed(c, cx - sp * 1.5, dY, r, kts);
  drawAttitude(c, cx - sp * 0.5, dY, r * 1.08, fl.pitch, fl.roll);
  drawAltimeter(c, cx + sp * 0.5, dY, r, alt);
  drawHsi(c, cx + sp * 1.5, dY, r, hdg, brg, wp ? wp.hudColor : '#ffbe4f');
  drawVsi(c, cx - sp * 2.5, dY + 6, r * 0.86, fl.verticalSpeed * UNITS.msToFpm);

  const bX = cx + sp * 2.08, bW = Math.min(W - bX - 18, 224);
  if (bW > 110) {
    const bY = dTop + 22, bH = pH - 34;
    c.fillStyle = '#0a0f16'; c.fillRect(bX, bY, bW, bH); c.strokeStyle = 'rgba(255,190,96,0.35)'; c.lineWidth = 1.4; c.strokeRect(bX, bY, bW, bH);
    c.fillStyle = '#ffbe4f'; c.font = '700 12px monospace'; c.textAlign = 'left'; c.fillText('EW-415 SYSTEMS', bX + 10, bY + 18);
    const mtr = (lb, f, y, col, val) => {
      c.fillStyle = '#9bb2c9'; c.font = '700 11px monospace'; c.textAlign = 'left'; c.fillText(lb, bX + 10, y);
      c.textAlign = 'right'; c.fillStyle = '#eff6ff'; c.fillText(val, bX + bW - 10, y);
      c.fillStyle = '#1b2430'; c.fillRect(bX + 10, y + 5, bW - 20, 9); c.fillStyle = col; c.fillRect(bX + 10, y + 5, (bW - 20) * clamp(f, 0, 1), 9);
    };
    mtr('TANK', fl.water, bY + 38, fl.dropping ? '#ff5448' : '#3ee6ff', `${Math.round(fl.water * 100)}% · ${fl.payloadKg}kg`);
    mtr('RPM', fl.rpm, bY + 64, '#76ffb4', `${Math.round(fl.rpm * 100)}%`);
    mtr('FUEL', fl.fuel, bY + 90, fl.fuel < 0.22 ? '#ff524f' : '#ffbe4f', `${Math.round(fl.fuel * 100)}%`);
    mtr('HULL', fl.hull, bY + 116, fl.hull < 0.4 ? '#ff524f' : '#6ef29e', `${Math.round(fl.hull * 100)}%`);
    const ly = bY + bH - 18, gOn = fl.gearPos > 0.85;
    c.fillStyle = '#9bb2c9'; c.textAlign = 'left'; c.fillText('GEAR', bX + 10, ly);
    for (let i = 0; i < 3; i += 1) { c.fillStyle = gOn ? '#46ff88' : '#3a424e'; c.beginPath(); c.arc(bX + 54 + i * 14, ly - 3, 4.5, 0, Math.PI * 2); c.fill(); }
    c.textAlign = 'right'; c.fillStyle = fl.flaps > 0.5 ? '#ffbe4f' : '#78899c'; c.fillText(fl.flaps > 0.5 ? 'FLAPS LAND' : 'FLAPS UP', bX + bW - 10, ly);
  }

  const tiles = [
    ['STALL', fl.stalling, '#ff3b3b'], ['HEAT', fl.heat > 0.25, '#ff6e24'], ['SCOOP', fl.scooping, '#3ae8ff'],
    ['DROP RDY', fl.water > 0.2 && !fl.onRunway, '#ffae38'], ['LOW FUEL', fl.fuel < 0.22, '#ffb42b'], ['GEAR DN', fl.gearPos > 0.85, '#42ff8a'],
  ];
  const tw = 72, sx = cx - tiles.length * (tw + 6) * 0.5, aY = dTop + 7;
  c.font = '700 11px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < tiles.length; i += 1) {
    const [s, on, col] = tiles[i], tx = sx + i * (tw + 6);
    c.fillStyle = on ? col : '#141a22'; c.fillRect(tx, aY, tw, 18); c.strokeStyle = on ? '#fff' : '#2f3a48'; c.lineWidth = 1; c.strokeRect(tx, aY, tw, 18);
    c.fillStyle = on ? '#0a0d12' : '#4a5768'; c.fillText(s, tx + tw * 0.5, aY + 9.5);
  }
  if (papi.active && mission.getPhase() === 'APPROACH') {
    const px = cx - 44, py = dTop - 16;
    c.fillStyle = 'rgba(10,14,20,0.78)'; c.fillRect(px - 10, py - 10, 108, 20);
    for (let i = 0; i < 4; i += 1) { c.fillStyle = papi.lights[i] === 'white' ? '#fffce0' : '#ff2e28'; c.beginPath(); c.arc(px + 10 + i * 22, py, 5.5, 0, Math.PI * 2); c.fill(); }
  }
  c.restore();
}
