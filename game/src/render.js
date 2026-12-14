// Sunspire Tactics — all drawing: the bright readable board, big unit
// silhouettes with class glyphs, move/range overlays that never hide the
// terrain, the forecast panel, turn-order strip and battle effects.

import { BOARD_W, BOARD_H, CLASSES, STATUS_INFO } from './data.js';
import { classOf, terrainAt, turnOrder, key } from './engine.js';

export const VIEW_W = 1280, VIEW_H = 720;
export const TILE = 60, OX = 14, OY = 66;
export const PX = 868, PW = 398;
export const tileCenter = (x, y) => ({ x: OX + x * TILE + TILE / 2, y: OY + y * TILE + TILE / 2 });
export function tileAtPixel(px, py) {
  const x = Math.floor((px - OX) / TILE), y = Math.floor((py - OY) / TILE);
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H ? { x, y } : null;
}

export const BUTTONS = [
  { id: 'end', label: 'END TURN  [E]', x: PX, y: 612, w: 190, h: 52 },
  { id: 'threat', label: 'ENEMY RANGE  [T]', x: PX + 202, y: 612, w: 196, h: 52 },
  { id: 'help', label: 'HELP [H]', x: 1010, y: 8, w: 82, h: 38 },
  { id: 'pause', label: 'PAUSE', x: 1100, y: 8, w: 82, h: 38 },
  { id: 'mute', label: 'SOUND [M]', x: 1190, y: 8, w: 82, h: 38 },
];

const HERO = '#0b7fd4', HERO_LIGHT = '#5ec2ff', FOE = '#d92b3a', FOE_LIGHT = '#ff7a6b';
const INK = '#17301f';

function hash(x, y, i) {
  let h = (x * 374761393 + y * 668265263 + i * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = weight + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---- terrain -------------------------------------------------------------
function drawTerrainTile(ctx, state, x, y, time) {
  const px = OX + x * TILE, py = OY + y * TILE;
  const kind = state.chapter.map[y][x];
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? '#7ccb4e' : '#8fd95e';
  ctx.fillRect(px, py, TILE, TILE);
  // grass speckles, fixed per tile so the board never shimmers
  ctx.fillStyle = 'rgba(46,110,32,0.35)';
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + hash(x, y, i) * (TILE - 12);
    const sy = py + 6 + hash(y, x, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 5);
  }
  if (kind === '-') {
    ctx.fillStyle = '#e8cf96';
    ctx.fillRect(px, py + 14, TILE, TILE - 28);
    ctx.fillStyle = 'rgba(150,110,50,0.5)';
    ctx.fillRect(px, py + 14, TILE, 3); ctx.fillRect(px, py + TILE - 17, TILE, 3);
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 14, py + 26 + hash(x, y, i) * 8, 6, 4);
  } else if (kind === 'R' || kind === 'B') {
    const grad = ctx.createLinearGradient(px, py, px + TILE, py);
    grad.addColorStop(0, '#1e9be0'); grad.addColorStop(0.5, '#35c4f5'); grad.addColorStop(1, '#1e9be0');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 18 + Math.sin(time / 500 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 46, wy + 5, px + 54, wy);
      ctx.stroke();
    }
    if (kind === 'B') {
      ctx.fillStyle = '#a9743c';
      ctx.fillRect(px, py + 10, TILE, TILE - 20);
      ctx.fillStyle = '#c98d4e';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 2 + i * 12, py + 12, 9, TILE - 24);
      ctx.fillStyle = '#7c5226';
      ctx.fillRect(px, py + 8, TILE, 5); ctx.fillRect(px, py + TILE - 13, TILE, 5);
    }
  } else if (kind === 'F') {
    ctx.fillStyle = 'rgba(24,90,40,0.35)';
    ctx.fillRect(px, py, TILE, TILE);
    const trees = [[18, 34, 17], [40, 26, 14], [30, 46, 15]];
    for (const [tx, ty, s] of trees) {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(px + tx - 2, py + ty + s - 4, 5, 8);
      ctx.fillStyle = '#166534';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - s); ctx.lineTo(px + tx - s * 0.72, py + ty + s); ctx.lineTo(px + tx + s * 0.72, py + ty + s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#22a355';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - s); ctx.lineTo(px + tx - s * 0.45, py + ty + s * 0.35); ctx.lineTo(px + tx + s * 0.45, py + ty + s * 0.35); ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'H') {
    ctx.fillStyle = '#d9c27a';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#b89b4e';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 48); ctx.lineTo(px + 30, py + 14); ctx.lineTo(px + 52, py + 48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8d79a';
    ctx.beginPath(); ctx.moveTo(px + 30, py + 14); ctx.lineTo(px + 40, py + 30); ctx.lineTo(px + 24, py + 30); ctx.closePath(); ctx.fill();
  } else if (kind === 'M') {
    ctx.fillStyle = '#9aa5ad';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#6e7a83';
    ctx.beginPath(); ctx.moveTo(px + 2, py + 56); ctx.lineTo(px + 24, py + 8); ctx.lineTo(px + 44, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#87939c';
    ctx.beginPath(); ctx.moveTo(px + 26, py + 56); ctx.lineTo(px + 44, py + 18); ctx.lineTo(px + 58, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(px + 24, py + 8); ctx.lineTo(px + 31, py + 20); ctx.lineTo(px + 18, py + 20); ctx.closePath(); ctx.fill();
  } else if (kind === 'T') {
    ctx.fillStyle = '#c7ccd1';
    ctx.fillRect(px + 4, py + 10, TILE - 8, TILE - 14);
    ctx.fillStyle = '#8f979e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + i * 14, py + 2, 9, 12);
    ctx.fillStyle = '#5d686f';
    ctx.fillRect(px + 24, py + 32, 12, 24);
    ctx.fillStyle = '#f5b301';
    ctx.beginPath(); ctx.moveTo(px + 30, py + 2); ctx.lineTo(px + 44, py + 7); ctx.lineTo(px + 30, py + 12); ctx.closePath(); ctx.fill();
    ctx.fillRect(px + 29, py + 2, 2, 14);
  } else if (kind === 'V') {
    ctx.fillStyle = '#f3e2b3';
    ctx.fillRect(px + 14, py + 28, 32, 24);
    ctx.fillStyle = '#c7512f';
    ctx.beginPath(); ctx.moveTo(px + 9, py + 30); ctx.lineTo(px + 30, py + 12); ctx.lineTo(px + 51, py + 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(px + 26, py + 38, 9, 14);
    ctx.fillStyle = '#ffe27a';
    ctx.fillRect(px + 17, py + 34, 7, 7); ctx.fillRect(px + 38, py + 34, 7, 7);
  }
  ctx.strokeStyle = 'rgba(23,48,31,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---- class glyphs: one bold silhouette per class -------------------------
export function drawGlyph(ctx, glyph, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const u = s; // half-size unit
  switch (glyph) {
    case 'sword':
      ctx.beginPath(); ctx.moveTo(-u * 0.7, u * 0.7); ctx.lineTo(u * 0.55, -u * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u * 0.55, -u * 0.55); ctx.lineTo(u * 0.85, -u * 0.85); ctx.lineTo(u * 0.35, -u * 0.8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-u * 0.25, u * 0.25); ctx.lineTo(u * 0.25, u * 0.75); ctx.stroke();
      break;
    case 'spear':
      ctx.beginPath(); ctx.moveTo(-u * 0.75, u * 0.8); ctx.lineTo(u * 0.45, -u * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u * 0.45, -u * 0.4); ctx.lineTo(u * 0.9, -u * 0.9); ctx.lineTo(u * 0.15, -u * 0.75); ctx.closePath(); ctx.fill();
      break;
    case 'axe':
      ctx.beginPath(); ctx.moveTo(-u * 0.5, u * 0.85); ctx.lineTo(u * 0.35, -u * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u * 0.1, -u * 0.85); ctx.quadraticCurveTo(u * 1.0, -u * 0.5, u * 0.75, u * 0.25);
      ctx.quadraticCurveTo(u * 0.35, -u * 0.1, u * 0.1, -u * 0.2); ctx.closePath(); ctx.fill();
      break;
    case 'bow':
      ctx.beginPath(); ctx.arc(-u * 0.25, 0, u * 0.85, -1.15, 1.15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u * 0.1, -u * 0.78); ctx.lineTo(u * 0.1, u * 0.78); ctx.lineWidth *= 0.55; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-u * 0.55, 0); ctx.lineTo(u * 0.75, 0); ctx.lineWidth *= 1.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u * 0.75, 0); ctx.lineTo(u * 0.45, -u * 0.22); ctx.lineTo(u * 0.45, u * 0.22); ctx.closePath(); ctx.fill();
      break;
    case 'flame':
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.95);
      ctx.quadraticCurveTo(u * 0.75, -u * 0.1, u * 0.55, u * 0.45);
      ctx.quadraticCurveTo(u * 0.4, u * 0.9, 0, u * 0.9);
      ctx.quadraticCurveTo(-u * 0.55, u * 0.9, -u * 0.6, u * 0.3);
      ctx.quadraticCurveTo(-u * 0.65, -u * 0.25, -u * 0.2, -u * 0.45);
      ctx.quadraticCurveTo(-u * 0.15, -u * 0.15, 0, -u * 0.95);
      ctx.closePath(); ctx.fill();
      break;
    case 'sun':
      ctx.beginPath(); ctx.arc(0, 0, u * 0.42, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * u * 0.58, Math.sin(a) * u * 0.58);
        ctx.lineTo(Math.cos(a) * u * 0.92, Math.sin(a) * u * 0.92);
        ctx.stroke();
      }
      break;
    case 'moon':
      ctx.beginPath(); ctx.arc(0, 0, u * 0.8, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke();
      ctx.beginPath(); ctx.arc(u * 0.42, 0, u * 0.62, Math.PI * 1.45, Math.PI * 0.55, true); ctx.stroke();
      break;
    case 'horse':
      ctx.beginPath();
      ctx.moveTo(-u * 0.8, u * 0.55); ctx.lineTo(-u * 0.35, -u * 0.15); ctx.lineTo(u * 0.05, -u * 0.8);
      ctx.lineTo(u * 0.45, -u * 0.55); ctx.lineTo(u * 0.85, -u * 0.15); ctx.lineTo(u * 0.5, u * 0.15);
      ctx.lineTo(u * 0.35, u * 0.75); ctx.lineTo(u * 0.05, u * 0.75); ctx.lineTo(-u * 0.1, u * 0.3);
      ctx.lineTo(-u * 0.45, u * 0.8); ctx.closePath(); ctx.fill();
      break;
    case 'fang':
      ctx.beginPath(); ctx.moveTo(-u * 0.55, -u * 0.8); ctx.quadraticCurveTo(-u * 0.4, u * 0.3, -u * 0.05, u * 0.9);
      ctx.quadraticCurveTo(u * 0.05, u * 0.2, u * 0.2, -u * 0.8); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(u * 0.35, -u * 0.8); ctx.quadraticCurveTo(u * 0.45, u * 0.1, u * 0.75, u * 0.6);
      ctx.quadraticCurveTo(u * 0.8, -u * 0.1, u * 0.8, -u * 0.8); ctx.closePath(); ctx.fill();
      break;
    case 'stone':
      ctx.beginPath(); ctx.arc(-u * 0.25, u * 0.25, u * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(u * 0.5, -u * 0.45, u * 0.34, 0, Math.PI * 2); ctx.fill();
      break;
    case 'crown':
      ctx.beginPath();
      ctx.moveTo(-u * 0.85, u * 0.6); ctx.lineTo(-u * 0.85, -u * 0.35); ctx.lineTo(-u * 0.4, u * 0.05);
      ctx.lineTo(0, -u * 0.75); ctx.lineTo(u * 0.4, u * 0.05); ctx.lineTo(u * 0.85, -u * 0.35);
      ctx.lineTo(u * 0.85, u * 0.6); ctx.closePath(); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, u * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---- units ---------------------------------------------------------------
function drawUnit(ctx, unit, ui, time) {
  const anim = ui.animPos.get(unit.id);
  const c = anim || tileCenter(unit.x, unit.y);
  const boss = !!classOf(unit).boss;
  const r = boss ? 25 : 22;
  const bob = unit.acted ? 0 : Math.sin(time / 420 + unit.id * 1.7) * 1.6;
  const cy = c.y + bob;

  ctx.fillStyle = 'rgba(20,40,20,0.30)';
  ctx.beginPath(); ctx.ellipse(c.x, c.y + r - 2, r * 0.85, 7, 0, 0, Math.PI * 2); ctx.fill();

  if (ui.selected === unit) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(c.x, cy, r + 6 + Math.sin(time / 160) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  // shield-shaped body: round top, pointed base — readable at thumbnail size
  const grad = ctx.createLinearGradient(c.x, cy - r, c.x, cy + r);
  if (unit.team === 'hero') { grad.addColorStop(0, HERO_LIGHT); grad.addColorStop(1, HERO); }
  else { grad.addColorStop(0, FOE_LIGHT); grad.addColorStop(1, FOE); }
  ctx.beginPath();
  ctx.moveTo(c.x - r, cy - r * 0.55);
  ctx.quadraticCurveTo(c.x - r, cy - r * 1.05, c.x, cy - r * 1.05);
  ctx.quadraticCurveTo(c.x + r, cy - r * 1.05, c.x + r, cy - r * 0.55);
  ctx.quadraticCurveTo(c.x + r, cy + r * 0.55, c.x, cy + r * 1.12);
  ctx.quadraticCurveTo(c.x - r, cy + r * 0.55, c.x - r, cy - r * 0.55);
  ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = boss ? 4 : 3;
  ctx.strokeStyle = boss ? '#ffd60a' : '#ffffff';
  ctx.stroke();
  if (unit.acted && unit.team === (ui.state.phase === 'player' ? 'hero' : 'foe')) {
    ctx.fillStyle = 'rgba(30,40,50,0.45)';
    ctx.fill();
  }
  drawGlyph(ctx, classOf(unit).glyph, c.x, cy - 2, boss ? 15 : 13.5, '#ffffff');

  // HP bar with the number inside — legible even shrunk
  const bw = 46, bh = 11, bx = c.x - bw / 2, by = cy - r - 17;
  ctx.fillStyle = 'rgba(15,30,20,0.85)';
  roundRect(ctx, bx - 1.5, by - 1.5, bw + 3, bh + 3, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffb703' : '#ef233c';
  if (frac > 0) { roundRect(ctx, bx, by, bw * frac, bh, 3); ctx.fill(); }
  text(ctx, String(unit.hp), c.x, by + bh / 2 + 0.5, 10.5, '#ffffff', 'center', 800);

  // name tag
  ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
  const nw = ctx.measureText(unit.name).width + 12;
  ctx.fillStyle = unit.team === 'hero' ? 'rgba(6,70,120,0.88)' : 'rgba(120,10,20,0.88)';
  roundRect(ctx, c.x - nw / 2, cy + r + 4, nw, 16, 8); ctx.fill();
  text(ctx, unit.name, c.x, cy + r + 12.5, 12, '#ffffff', 'center', 800);

  // status pips
  const active = Object.keys(unit.status).filter(s => unit.status[s] > 0);
  const colors = { burn: '#ff7b00', stun: '#ffd60a', slow: '#4cc9f0', shield: '#b8f1cc' };
  active.forEach((s, i) => {
    ctx.fillStyle = colors[s];
    ctx.beginPath(); ctx.arc(c.x + r - 2 - i * 13, cy - r + 2, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#17301f'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, s[0].toUpperCase(), c.x + r - 2 - i * 13, cy - r + 2.5, 9, '#17301f', 'center', 900);
  });
  if (unit.cd === 0 && !unit.acted) {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(c.x - r + 2, cy - r + 2, 5.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, '★', c.x - r + 2, cy - r + 2.5, 9, '#7a5200', 'center', 900);
  }
}

// ---- overlays ------------------------------------------------------------
function drawOverlays(ctx, ui, time) {
  const { state } = ui;
  if (ui.showThreat && ui.threat) {
    ctx.fillStyle = 'rgba(217,4,120,0.20)';
    for (const k of ui.threat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (ui.reachable) {
    for (const node of ui.reachable.values()) {
      const px = OX + node.x * TILE, py = OY + node.y * TILE;
      ctx.fillStyle = 'rgba(0,180,255,0.42)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
    }
  }
  if (ui.rangeTiles) {
    for (const t of ui.rangeTiles) {
      const px = OX + t.x * TILE, py = OY + t.y * TILE;
      ctx.fillStyle = 'rgba(255,110,0,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(255,80,0,0.85)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ui.targetTiles) {
    const pulse = 3 + Math.sin(time / 150) * 1.5;
    for (const t of ui.targetTiles) {
      const px = OX + t.x * TILE, py = OY + t.y * TILE;
      ctx.strokeStyle = '#ff2e2e'; ctx.lineWidth = 4;
      const L = 15, m = 3;
      for (const [cx, cy, sx, sy] of [[px + m, py + m, 1, 1], [px + TILE - m, py + m, -1, 1],
                                      [px + m, py + TILE - m, 1, -1], [px + TILE - m, py + TILE - m, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * L);
        ctx.stroke();
      }
      void pulse;
    }
  }
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.setLineDash([2, 10]); ctx.lineCap = 'round';
    ctx.beginPath();
    ui.pathPreview.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (ui.cursor) {
    const px = OX + ui.cursor.x * TILE, py = OY + ui.cursor.y * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
  }
  void state;
}

// ---- side panel ----------------------------------------------------------
function panelBox(ctx, y, h, title) {
  ctx.fillStyle = 'rgba(255,252,240,0.96)';
  roundRect(ctx, PX, y, PW, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(23,48,31,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (title) text(ctx, title, PX + 14, y + 17, 14, '#7a5200', 'left', 900);
}

function drawTurnOrder(ctx, ui) {
  panelBox(ctx, OY, 104, 'TURN ORDER  ·  fastest acts first');
  const order = turnOrder(ui.state);
  order.forEach((unit, i) => {
    const col = i % 8, row = Math.floor(i / 8);
    const cx = PX + 30 + col * 47, cy = OY + 52 + row * 40;
    const currentTeam = ui.state.phase === 'player' ? 'hero' : 'foe';
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fillStyle = unit.team === 'hero' ? HERO : FOE;
    ctx.fill();
    ctx.lineWidth = unit.team === currentTeam && !unit.acted ? 3.5 : 1.5;
    ctx.strokeStyle = unit.team === currentTeam && !unit.acted ? '#ffd60a' : 'rgba(255,255,255,0.8)';
    ctx.stroke();
    drawGlyph(ctx, classOf(unit).glyph, cx, cy, 10, '#ffffff');
    if (unit.acted) {
      ctx.fillStyle = 'rgba(20,30,40,0.55)';
      ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
      text(ctx, '✓', cx, cy + 1, 16, '#ffffff', 'center', 900);
    }
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(15,30,20,0.7)';
    ctx.fillRect(cx - 15, cy + 19, 30, 5);
    ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffb703' : '#ef233c';
    ctx.fillRect(cx - 15, cy + 19, 30 * frac, 5);
  });
}

function statLine(ctx, label, value, x, y, color = INK) {
  text(ctx, label, x, y, 15, '#5a6b5f', 'left', 700);
  text(ctx, value, x + 104, y, 20, color, 'left', 900);
}

function drawForecast(ctx, ui) {
  const y = 182, h = 196;
  panelBox(ctx, y, h, ui.forecast ? '⚔  BATTLE FORECAST' : 'UNIT');
  const unit = ui.forecast ? ui.forecast.attacker : (ui.selected || ui.hoverUnit);
  if (!unit) {
    text(ctx, 'Click a blue hero to move.', PX + 16, y + 52, 17, INK);
    text(ctx, 'Blue tiles = movement range.', PX + 16, y + 80, 15, '#5a6b5f');
    text(ctx, 'Orange dots = weapon range.', PX + 16, y + 104, 15, '#5a6b5f');
    text(ctx, 'Red brackets = can strike now.', PX + 16, y + 128, 15, '#5a6b5f');
    text(ctx, '★ = special ability ready.', PX + 16, y + 152, 15, '#5a6b5f');
    return;
  }
  const cls = classOf(unit);
  ctx.beginPath(); ctx.arc(PX + 38, y + 58, 24, 0, Math.PI * 2);
  ctx.fillStyle = unit.team === 'hero' ? HERO : FOE; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  drawGlyph(ctx, cls.glyph, PX + 38, y + 58, 15, '#ffffff');
  text(ctx, unit.name, PX + 74, y + 46, 23, INK, 'left', 900);
  text(ctx, cls.label + ' · HP ' + unit.hp + '/' + unit.maxHp, PX + 74, y + 72, 13, '#5a6b5f');
  const status = Object.keys(unit.status).filter(s => unit.status[s] > 0)
    .map(s => STATUS_INFO[s].label).join(', ');
  if (status) text(ctx, status, PX + 74, y + 92, 13.5, '#c7512f', 'left', 800);

  if (ui.forecast) {
    const f = ui.forecast.data, foe = ui.forecast.defender;
    text(ctx, '▶', PX + 196, y + 58, 22, '#c7512f', 'center', 900);
    ctx.beginPath(); ctx.arc(PX + 238, y + 58, 24, 0, Math.PI * 2);
    ctx.fillStyle = foe.team === 'hero' ? HERO : FOE; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    drawGlyph(ctx, classOf(foe).glyph, PX + 238, y + 58, 15, '#ffffff');
    text(ctx, foe.name, PX + 274, y + 46, 23, INK, 'left', 900);
    text(ctx, classOf(foe).label + ' · HP ' + foe.hp + '/' + foe.maxHp, PX + 274, y + 72, 13, '#5a6b5f');
    if (f.kills) {
      ctx.fillStyle = '#d92b3a';
      roundRect(ctx, PX + 274, y + 84, 96, 22, 6); ctx.fill();
      text(ctx, 'LETHAL!', PX + 322, y + 95.5, 14, '#ffffff', 'center', 900);
    }
    const ly = y + 128;
    statLine(ctx, 'Damage', f.dmg + (f.strikes > 1 ? ' ×2' : ''), PX + 18, ly, '#c7512f');
    statLine(ctx, 'Hit', f.hit + '%', PX + 215, ly);
    statLine(ctx, 'Crit', f.crit + '%', PX + 18, ly + 28);
    if (f.counter) statLine(ctx, 'Counter', f.counter.dmg + ' · ' + f.counter.hit + '%', PX + 215, ly + 28, '#8a1c2b');
    else statLine(ctx, 'Counter', 'none', PX + 215, ly + 28, '#2e7d32');
    const terr = terrainAt(ui.state, foe.x, foe.y);
    text(ctx, foe.name + ' stands on ' + terr.name + (terr.def ? ' (+' + terr.def + ' DEF' : '') +
      (terr.avo ? ', +' + terr.avo + ' dodge)' : terr.def ? ')' : ''),
      PX + 18, ly + 56, 13.5, '#5a6b5f');
  } else {
    const ly = y + 118;
    statLine(ctx, 'Attack', String(cls.atk), PX + 18, ly);
    statLine(ctx, 'Defence', String(cls.def), PX + 210, ly);
    statLine(ctx, 'Move', String(cls.move), PX + 18, ly + 27);
    statLine(ctx, 'Range', cls.range[0] + '–' + cls.range[1], PX + 210, ly + 27);
    text(ctx, '★ ' + cls.ability.name + (unit.cd > 0 ? ' (ready in ' + unit.cd + ')' : ' — READY'),
      PX + 18, ly + 54, 15, unit.cd > 0 ? '#8a8a8a' : '#7a5200', 'left', 900);
  }
}

function drawPanel(ctx, ui) {
  drawTurnOrder(ctx, ui);
  drawForecast(ctx, ui);
  const oy = 388;
  panelBox(ctx, oy, 92, 'OBJECTIVE');
  text(ctx, ui.state.chapter.objective, PX + 14, oy + 42, 16.5, INK, 'left', 800);
  const heroes = ui.state.units.filter(u => u.alive && u.team === 'hero').length;
  const foes = ui.state.units.filter(u => u.alive && u.team === 'foe').length;
  ctx.fillStyle = HERO; roundRect(ctx, PX + 14, oy + 56, 150, 26, 7); ctx.fill();
  text(ctx, '⚑ Heroes  ' + heroes, PX + 89, oy + 69.5, 15, '#ffffff', 'center', 900);
  ctx.fillStyle = FOE; roundRect(ctx, PX + 176, oy + 56, 150, 26, 7); ctx.fill();
  text(ctx, '☠ Enemies  ' + foes, PX + 251, oy + 69.5, 15, '#ffffff', 'center', 900);
  text(ctx, 'Turn ' + ui.state.turn, PX + 384, oy + 69.5, 15, INK, 'right', 900);

  const ly = 490;
  panelBox(ctx, ly, 112, 'BATTLE LOG');
  const lines = ui.state.log.slice(-4);
  lines.forEach((line, i) => {
    const shown = line.length > 52 ? line.slice(0, 51) + '…' : line;
    text(ctx, shown, PX + 14, ly + 42 + i * 19, 13.5, i === lines.length - 1 ? INK : '#6b7a6f', 'left', i === lines.length - 1 ? 800 : 600);
  });

  for (const b of BUTTONS.slice(0, 2)) {
    const active = b.id === 'threat' && ui.showThreat;
    const enabled = b.id !== 'end' || (ui.state.phase === 'player' && !ui.busy && !ui.state.over);
    ctx.fillStyle = !enabled ? '#9db3a4' : active ? '#d90478' : b.id === 'end' ? '#f5b301' : '#17301f';
    roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 16, b.id === 'end' && enabled ? '#4a3200' : '#ffffff', 'center', 900);
  }
}

// ---- effects -------------------------------------------------------------
export function drawEffects(ctx, ui) {
  for (const p of ui.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const s of ui.slashes) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.strokeStyle = s.color; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 30, s.angle - 0.9, s.angle + 0.9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const f of ui.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = '900 ' + f.size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,30,20,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, ui) {
  if (!ui.banner || ui.banner.life <= 0) return;
  const a = Math.min(1, ui.banner.life);
  ctx.globalAlpha = a;
  const w = 560, x = OX + (BOARD_W * TILE - w) / 2, y = OY + 238;
  ctx.fillStyle = ui.banner.color;
  roundRect(ctx, x, y, w, 84, 16); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, ui.banner.title, x + w / 2, y + 32, 38, '#ffffff', 'center', 900);
  if (ui.banner.sub) text(ctx, ui.banner.sub, x + w / 2, y + 62, 17, 'rgba(255,255,255,0.92)', 'center', 700);
  ctx.globalAlpha = 1;
}

// ---- whole frame ---------------------------------------------------------
export function drawBattle(ctx, ui, time) {
  const { state } = ui;
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#bfe9ff'); sky.addColorStop(0.5, '#e6f7d8'); sky.addColorStop(1, '#cdeeb4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // header
  ctx.fillStyle = '#17301f';
  ctx.fillRect(0, 0, VIEW_W, 54);
  drawGlyph(ctx, 'sun', 34, 27, 17, '#ffd60a');
  text(ctx, 'SUNSPIRE TACTICS', 60, 27, 25, '#ffffff', 'left', 900);
  text(ctx, state.chapter.title, 330, 27, 18, '#ffd60a', 'left', 800);
  const phaseText = state.over ? (state.over === 'victory' ? 'VICTORY' : 'DEFEAT')
    : state.phase === 'player' ? 'YOUR PHASE' : 'ENEMY PHASE';
  ctx.fillStyle = state.phase === 'player' && !state.over ? HERO : FOE;
  roundRect(ctx, 700, 8, 190, 38, 10); ctx.fill();
  text(ctx, phaseText, 795, 27.5, 18, '#ffffff', 'center', 900);
  for (const b of BUTTONS.slice(2)) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    text(ctx, b.id === 'mute' && ui.muted ? 'MUTED' : b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 13, '#ffffff', 'center', 800);
  }

  ctx.save();
  if (ui.shake > 0) {
    ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  }
  // board frame
  ctx.fillStyle = '#5d4423';
  roundRect(ctx, OX - 7, OY - 7, BOARD_W * TILE + 14, BOARD_H * TILE + 14, 12); ctx.fill();
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTerrainTile(ctx, state, x, y, time);
  drawOverlays(ctx, ui, time);
  const sorted = state.units.filter(u => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, unit, ui, time);
  drawEffects(ctx, ui);
  ctx.restore();

  drawPanel(ctx, ui);
  drawBanner(ctx, ui);

  // bottom hint bar
  ctx.fillStyle = 'rgba(23,48,31,0.92)';
  roundRect(ctx, OX - 7, 678, BOARD_W * TILE + 14, 36, 10); ctx.fill();
  text(ctx, ui.hint || '', OX + 8, 696.5, 15.5, '#ffffff', 'left', 700);
  text(ctx, 'Tab next · A ability · Space wait · Esc cancel',
    PX + PW, 696.5, 13, '#41604c', 'right', 700);
}

// ---- screens -------------------------------------------------------------
function dimBoard(ctx) {
  ctx.fillStyle = 'rgba(16,34,24,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function drawTitle(ctx, ui, time) {
  drawBattle(ctx, ui, time);
  dimBoard(ctx);
  const w = 760, x = (VIEW_W - w) / 2, y = 92;
  ctx.fillStyle = 'rgba(255,252,240,0.98)';
  roundRect(ctx, x, y, w, 520, 22); ctx.fill();
  ctx.strokeStyle = '#f5b301'; ctx.lineWidth = 5; ctx.stroke();
  drawGlyph(ctx, 'sun', VIEW_W / 2, y + 74, 40, '#f5b301');
  text(ctx, 'SUNSPIRE TACTICS', VIEW_W / 2, y + 140, 54, INK, 'center', 900);
  text(ctx, 'Lead six heroes across river, pinewood and bastion.', VIEW_W / 2, y + 182, 19, '#41604c', 'center', 700);
  text(ctx, 'Move on blue tiles, strike red brackets, mind the forecast —', VIEW_W / 2, y + 210, 17, '#41604c', 'center', 600);
  text(ctx, 'terrain, weapon triangle and abilities decide every battle.', VIEW_W / 2, y + 234, 17, '#41604c', 'center', 600);
  const classes = ['knight', 'lancer', 'archer', 'mage', 'cleric', 'rider'];
  classes.forEach((cls, i) => {
    const cx = VIEW_W / 2 - 250 + i * 100, cy = y + 300;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = HERO; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.stroke();
    drawGlyph(ctx, CLASSES[cls].glyph, cx, cy, 22, '#ffffff');
    text(ctx, CLASSES[cls].label, cx, cy + 52, 14.5, INK, 'center', 800);
  });
  ctx.fillStyle = '#f5b301';
  roundRect(ctx, VIEW_W / 2 - 170, y + 392, 340, 62, 14); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '▶  BEGIN CHAPTER 1', VIEW_W / 2, y + 424, 24, '#4a3200', 'center', 900);
  text(ctx, 'Mouse or keyboard · H for help · M for sound · 3 chapters', VIEW_W / 2, y + 484, 15, '#6b7a6f', 'center', 700);
}

export function drawHelp(ctx, ui, time) {
  drawBattle(ctx, ui, time);
  dimBoard(ctx);
  const w = 820, x = (VIEW_W - w) / 2, y = 70;
  ctx.fillStyle = 'rgba(255,252,240,0.98)';
  roundRect(ctx, x, y, w, 580, 20); ctx.fill();
  ctx.strokeStyle = '#f5b301'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, y + 44, 34, INK, 'center', 900);
  const rows = [
    ['Select a hero', 'Click a blue unit (or Tab to cycle). Blue tiles are its movement range.'],
    ['Move & strike', 'Click a blue tile to move, then a red-bracketed enemy to attack.'],
    ['Forecast', 'Hover an enemy: damage, hit %, crit % and the counterattack are shown.'],
    ['Abilities ★', 'Press A or click the ★ button. Fireball splashes, Bulwark shields,'],
    ['', 'Radiance heals the party, Sun Charge stuns. Cooldown: 3 phases.'],
    ['Terrain', 'Pinewood +dodge, Highland +DEF, Bastion/Village heal each phase.'],
    ['', 'Rivers and crags block movement — hold the bridge!'],
    ['Weapon triangle', 'Sword beats axe, axe beats spear, spear beats sword (±2 dmg, ±10 hit).'],
    ['Speed', 'A unit 4+ SPD faster strikes twice. Watch the turn-order strip.'],
    ['Status', 'Burning −3 HP/phase, Stunned skips a phase, Slowed halves movement.'],
    ['Keys', 'Arrows + Enter, Tab next, A ability, Space wait, T enemy range,'],
    ['', 'E end turn, H help, P pause, M mute, Esc cancel.'],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, x + 44, y + 96 + i * 36, 16.5, '#7a5200', 'left', 900);
    text(ctx, b, x + 230, y + 96 + i * 36, 16.5, INK, 'left', 600);
  });
  text(ctx, 'Click anywhere or press H / Esc to return', VIEW_W / 2, y + 540, 16, '#6b7a6f', 'center', 700);
}

export function drawPause(ctx, ui, time) {
  drawBattle(ctx, ui, time);
  dimBoard(ctx);
  text(ctx, 'PAUSED', VIEW_W / 2, 300, 64, '#ffffff', 'center', 900);
  text(ctx, 'Press P or click to resume · R restarts the chapter', VIEW_W / 2, 356, 20, '#ffffff', 'center', 700);
}

export function drawChapterIntro(ctx, ui, time) {
  drawBattle(ctx, ui, time);
  dimBoard(ctx);
  const w = 780, x = (VIEW_W - w) / 2, y = 170;
  ctx.fillStyle = 'rgba(255,252,240,0.98)';
  roundRect(ctx, x, y, w, 330, 20); ctx.fill();
  ctx.strokeStyle = '#f5b301'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, ui.state.chapter.title, VIEW_W / 2, y + 62, 36, INK, 'center', 900);
  const words = ui.state.chapter.intro.split(' ');
  const lines = [''];
  for (const word of words) {
    if ((lines[lines.length - 1] + ' ' + word).length > 62) lines.push(word);
    else lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + word;
  }
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, y + 116 + i * 30, 18, '#41604c', 'center', 600));
  text(ctx, 'Objective: ' + ui.state.chapter.objective, VIEW_W / 2, y + 116 + lines.length * 30 + 16, 18, '#c7512f', 'center', 900);
  ctx.fillStyle = '#f5b301';
  roundRect(ctx, VIEW_W / 2 - 140, y + 248, 280, 54, 13); ctx.fill();
  text(ctx, '▶  TO BATTLE', VIEW_W / 2, y + 276, 22, '#4a3200', 'center', 900);
}

export function drawEnd(ctx, ui, time) {
  drawBattle(ctx, ui, time);
  const victory = ui.state.over === 'victory';
  ctx.fillStyle = victory ? 'rgba(30,90,30,0.45)' : 'rgba(90,16,24,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 720, x = (VIEW_W - w) / 2, y = 150;
  ctx.fillStyle = 'rgba(255,252,240,0.98)';
  roundRect(ctx, x, y, w, 400, 22); ctx.fill();
  ctx.strokeStyle = victory ? '#37d67a' : '#d92b3a'; ctx.lineWidth = 5; ctx.stroke();
  drawGlyph(ctx, victory ? 'sun' : 'moon', VIEW_W / 2, y + 70, 36, victory ? '#f5b301' : '#8a1c2b');
  text(ctx, victory ? 'VICTORY!' : 'DEFEAT', VIEW_W / 2, y + 140, 56, INK, 'center', 900);
  const heroes = ui.state.units.filter(u => u.alive && u.team === 'hero').length;
  text(ctx, victory
    ? ui.state.chapter.title + ' cleared in ' + ui.state.turn + ' turns · ' + heroes + ' heroes standing'
    : 'The heroes have fallen on turn ' + ui.state.turn + '. The Sunspire still waits.',
    VIEW_W / 2, y + 188, 18, '#41604c', 'center', 700);
  const last = ui.state.chapterIndex >= 2;
  ctx.fillStyle = '#f5b301';
  roundRect(ctx, VIEW_W / 2 - 190, y + 232, 380, 60, 14); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, victory ? (last ? '▶  PLAY AGAIN' : '▶  NEXT CHAPTER') : '↻  RETRY CHAPTER',
    VIEW_W / 2, y + 263, 24, '#4a3200', 'center', 900);
  text(ctx, 'Enter / click to continue', VIEW_W / 2, y + 338, 15, '#6b7a6f', 'center', 700);
}

export { key };
