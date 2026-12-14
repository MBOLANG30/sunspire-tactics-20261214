// Sunspire Tactics — input, screens and battle flow: mouse and keyboard
// control, animated enemy phases, chapter progression, and the glue
// between the pure engine (engine.js) and the drawing (render.js).

import { CHAPTERS, CLASSES } from './data.js';
import {
  newBattle, reachableTiles, rangeRing, threatTiles, forecast, attack,
  healAlly, moveUnit, abilityTargets, useAbility, endPhase, aiStep,
  unitAt, living, classOf, dist, key,
} from './engine.js';
import {
  VIEW_W, VIEW_H, BUTTONS, PX, PW, tileCenter, tileAtPixel,
  drawBattle, drawTitle, drawHelp, drawPause, drawChapterIntro, drawEnd,
} from './render.js';
import { startAudio, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const ui = {
  state: newBattle(0, 20261214),
  screen: 'title', // title | intro | battle | help | pause | end
  selected: null, hoverUnit: null, cursor: { x: 1, y: 4 },
  reachable: null, rangeTiles: null, targetTiles: null, pathPreview: null,
  forecast: null, showThreat: false, threat: null,
  particles: [], floaters: [], slashes: [], animPos: new Map(),
  banner: null, shake: 0, busy: false, muted: false,
  hint: 'Click BEGIN to start Chapter 1.',
};
let mode = 'idle'; // idle | selected | target | ability
let hoverTile = null;
let returnScreen = 'battle';

const ABILITY_CHIP = { x: 24, y: 76, w: 252, h: 44 };
const WAIT_CHIP = { x: 286, y: 76, w: 150, h: 44 };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const inRect = (px, py, r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;

// ---- effects -------------------------------------------------------------
function burst(x, y, colors, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.9);
    ui.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      life: 0.55 + Math.random() * 0.5, color: colors[i % colors.length],
      size: 2.5 + Math.random() * 3.5,
    });
  }
}
function floater(x, y, textValue, color, size = 26) {
  ui.floaters.push({ x, y, text: textValue, color, size, life: 1.15 });
}
function showBanner(title, sub, color) {
  ui.banner = { title, sub, color, life: 1.6 };
}

async function animateEvents(events) {
  for (const ev of events) {
    if (ev.type === 'move') {
      sfx.move();
      const path = ev.path;
      for (let i = 1; i < path.length; i++) {
        const from = tileCenter(path[i - 1].x, path[i - 1].y);
        const to = tileCenter(path[i].x, path[i].y);
        const steps = 6;
        for (let s = 1; s <= steps; s++) {
          ui.animPos.set(ev.unit.id, {
            x: from.x + (to.x - from.x) * s / steps,
            y: from.y + (to.y - from.y) * s / steps - Math.sin(s / steps * Math.PI) * 7,
          });
          await sleep(16);
        }
      }
      ui.animPos.delete(ev.unit.id);
    } else if (ev.type === 'strike') {
      const c = tileCenter(ev.to.x, ev.to.y);
      const from = tileCenter(ev.from.x, ev.from.y);
      ui.slashes.push({ x: c.x, y: c.y, angle: Math.atan2(c.y - from.y, c.x - from.x), life: 0.5, color: ev.crit ? '#ffd60a' : '#ffffff' });
      burst(c.x, c.y, ev.crit ? ['#ffd60a', '#ff7b00', '#ffffff'] : ['#ffffff', '#ffb703'], ev.crit ? 26 : 15);
      if (ev.crit) { ui.shake = 9; sfx.crit(); } else sfx.strike();
      await sleep(ev.crit ? 300 : 210);
    } else if (ev.type === 'damage') {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      floater(c.x, c.y - 42, '-' + ev.amount, ev.kind === 'crit' ? '#ffd60a' : ev.kind === 'fire' || ev.kind === 'burn' ? '#ff7b00' : '#ff2e2e', ev.kind === 'crit' ? 36 : 27);
      await sleep(170);
    } else if (ev.type === 'miss') {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      floater(c.x, c.y - 42, ev.why === 'cover' ? 'COVER!' : 'MISS', '#e8f6ff', 23);
      sfx.miss();
      await sleep(260);
    } else if (ev.type === 'heal') {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      floater(c.x, c.y - 42, '+' + ev.amount, '#37d67a', 27);
      burst(c.x, c.y, ['#37d67a', '#b8f1cc', '#ffffff'], 14, 80);
      sfx.heal();
      await sleep(230);
    } else if (ev.type === 'death') {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      burst(c.x, c.y, ev.unit.team === 'hero' ? ['#5ec2ff', '#ffffff'] : ['#ff7a6b', '#ffd60a'], 34, 170);
      floater(c.x, c.y - 46, 'FALLEN', '#ffffff', 24);
      sfx.death();
      await sleep(340);
    } else if (ev.type === 'ability') {
      const c = tileCenter(ev.x, ev.y);
      if (ev.ability === 'fireball') {
        burst(c.x, c.y, ['#ff7b00', '#ffd60a', '#d92b3a'], 46, 220);
        ui.shake = 11; sfx.fire();
        await sleep(420);
      } else if (ev.ability === 'radiance') {
        burst(c.x, c.y, ['#ffd60a', '#fff3b0', '#ffffff'], 30, 150);
        sfx.heal();
        await sleep(300);
      } else {
        burst(c.x, c.y, ['#ffd60a', '#ffffff'], 18, 130);
        sfx.confirm();
        await sleep(220);
      }
    } else if (ev.type === 'status') {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      floater(c.x, c.y - 58, ev.status.toUpperCase(), '#ffd60a', 19);
      await sleep(150);
    } else if (ev.type === 'phase') {
      if (ev.team === 'enemy') showBanner('ENEMY PHASE', 'The raiders move…', '#b3001b');
      else showBanner('YOUR PHASE', 'Turn ' + ev.turn + ' — command your heroes', '#0b7fd4');
      sfx.banner();
      await sleep(650);
    } else if (ev.type === 'stunned') {
      const c = tileCenter(ev.unit.x, ev.unit.y);
      floater(c.x, c.y - 42, 'STUNNED', '#ffd60a', 22);
      await sleep(240);
    }
  }
  ui.shake = 0;
}

// ---- selection -----------------------------------------------------------
function targetsFrom(unit, x, y) {
  const [lo, hi] = classOf(unit).range;
  return living(ui.state, unit.team === 'hero' ? 'foe' : 'hero')
    .filter(f => { const d = Math.abs(f.x - x) + Math.abs(f.y - y); return d >= lo && d <= hi; });
}

function refreshSelection() {
  ui.forecast = null;
  ui.pathPreview = null;
  if (!ui.selected) {
    ui.reachable = null; ui.rangeTiles = null; ui.targetTiles = null;
    return;
  }
  const unit = ui.selected;
  if (mode === 'selected') {
    ui.reachable = reachableTiles(ui.state, unit);
    let anchor = { x: unit.x, y: unit.y };
    if (hoverTile) {
      const node = ui.reachable.get(key(hoverTile.x, hoverTile.y));
      if (node) { anchor = node; ui.pathPreview = node.path; }
    }
    ui.rangeTiles = rangeRing(unit, anchor.x, anchor.y)
      .filter(t => !ui.reachable.has(key(t.x, t.y)));
    ui.targetTiles = targetsFrom(unit, anchor.x, anchor.y).map(f => ({ x: f.x, y: f.y }));
    // Forecast against a hovered enemy reachable from the anchor square.
    if (hoverTile) {
      const foe = unitAt(ui.state, hoverTile.x, hoverTile.y);
      if (foe && foe.team !== unit.team) {
        const saved = { x: unit.x, y: unit.y };
        unit.x = anchor.x; unit.y = anchor.y;
        const d = dist(unit, foe);
        const [lo, hi] = classOf(unit).range;
        if (d >= lo && d <= hi) ui.forecast = { attacker: unit, defender: foe, data: forecast(ui.state, unit, foe) };
        unit.x = saved.x; unit.y = saved.y;
      }
    }
  } else if (mode === 'target') {
    ui.reachable = null;
    ui.rangeTiles = rangeRing(unit, unit.x, unit.y);
    ui.targetTiles = targetsFrom(unit, unit.x, unit.y).map(f => ({ x: f.x, y: f.y }));
    if (hoverTile) {
      const foe = unitAt(ui.state, hoverTile.x, hoverTile.y);
      if (foe && foe.team !== unit.team && ui.targetTiles.some(t => t.x === foe.x && t.y === foe.y)) {
        ui.forecast = { attacker: unit, defender: foe, data: forecast(ui.state, unit, foe) };
      }
    }
  } else if (mode === 'ability') {
    ui.reachable = null; ui.rangeTiles = null;
    ui.targetTiles = abilityTargets(ui.state, unit).map(t => ({ x: t.x, y: t.y }));
    if (hoverTile) {
      const foe = unitAt(ui.state, hoverTile.x, hoverTile.y);
      if (foe && foe.team !== unit.team && ui.targetTiles.some(t => t.x === foe.x && t.y === foe.y)) {
        ui.forecast = { attacker: unit, defender: foe, data: forecast(ui.state, unit, foe, { single: true }) };
      }
    }
  }
  if (ui.showThreat) ui.threat = threatTiles(ui.state, 'foe');
}

function select(unit) {
  ui.selected = unit;
  mode = 'selected';
  ui.cursor = { x: unit.x, y: unit.y };
  ui.hint = unit.name + ' the ' + classOf(unit).label + ' — click a blue tile to move, a red enemy to strike, ★ for ' + classOf(unit).ability.name + '.';
  sfx.select();
  refreshSelection();
}

function deselect() {
  ui.selected = null;
  mode = 'idle';
  ui.hint = 'Click a blue hero. Tab cycles heroes, E ends the turn.';
  refreshSelection();
}

async function afterAction() {
  deselect();
  if (ui.state.over) {
    await sleep(500);
    ui.banner = null;
    ui.screen = 'end';
    if (ui.state.over === 'victory') sfx.victory(); else sfx.defeat();
    return;
  }
  const ready = living(ui.state, 'hero').filter(u => !u.acted);
  ui.hint = ready.length
    ? ready.length + ' hero' + (ready.length > 1 ? 'es' : '') + ' still to act — Tab for next, E to end turn.'
    : 'All heroes have acted — press E / END TURN.';
}

async function doAttack(attacker, defender) {
  ui.busy = true;
  const events = attack(ui.state, attacker, defender);
  ui.forecast = null;
  await animateEvents(events);
  ui.busy = false;
  await afterAction();
}

async function doAbility(unit, target) {
  ui.busy = true;
  const events = useAbility(ui.state, unit, target);
  await animateEvents(events);
  ui.busy = false;
  await afterAction();
}

async function doWait(unit) {
  unit.acted = true;
  sfx.confirm();
  await afterAction();
}

async function endTurn() {
  if (ui.busy || ui.state.phase !== 'player' || ui.state.over) return;
  deselect();
  ui.busy = true;
  await animateEvents(endPhase(ui.state)); // -> enemy phase banner + ticks
  while (!ui.state.over) {
    const events = aiStep(ui.state, 'foe');
    if (!events) break;
    await animateEvents(events);
    await sleep(120);
  }
  if (!ui.state.over) await animateEvents(endPhase(ui.state)); // -> your phase
  ui.busy = false;
  if (ui.state.over) {
    ui.banner = null;
    ui.screen = 'end';
    if (ui.state.over === 'victory') sfx.victory(); else sfx.defeat();
  } else {
    ui.hint = 'Your phase — click a blue hero. Red range button shows enemy threat.';
  }
  refreshSelection();
}

function startChapter(index) {
  ui.state = newBattle(index, 20261214 + index * 977);
  ui.screen = 'intro';
  ui.selected = null; mode = 'idle';
  ui.particles = []; ui.floaters = []; ui.slashes = []; ui.animPos.clear();
  ui.showThreat = false; ui.threat = null;
  ui.hint = ui.state.chapter.title + ' — ' + ui.state.chapter.objective + '.';
  refreshSelection();
}

function beginBattle() {
  ui.screen = 'battle';
  showBanner('YOUR PHASE', ui.state.chapter.objective, '#0b7fd4');
  ui.hint = 'Click a blue hero to move. Blue = movement, orange = weapon range, red = strike now.';
  sfx.banner();
}

// ---- input ---------------------------------------------------------------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * VIEW_W / rect.width,
    y: (event.clientY - rect.top) * VIEW_H / rect.height,
  };
}

async function handleTileClick(tile) {
  const state = ui.state;
  if (ui.busy || state.phase !== 'player' || state.over) return;
  const clicked = unitAt(state, tile.x, tile.y);

  if (mode === 'ability' && ui.selected) {
    const target = abilityTargets(state, ui.selected)
      .find(t => t.x === tile.x && t.y === tile.y);
    if (target) { await doAbility(ui.selected, target); return; }
    mode = 'target'; refreshSelection(); sfx.cancel(); return;
  }

  if ((mode === 'selected' || mode === 'target') && ui.selected) {
    const unit = ui.selected;
    // Strike a foe in range from the current square.
    if (clicked && clicked.team === 'foe' &&
        targetsFrom(unit, unit.x, unit.y).includes(clicked)) {
      await doAttack(unit, clicked);
      return;
    }
    // Cleric mends an ally in range.
    if (clicked && clicked.team === 'hero' && clicked !== unit && classOf(unit).healer &&
        dist(unit, clicked) >= 1 && dist(unit, clicked) <= 2 && clicked.hp < clicked.maxHp) {
      ui.busy = true;
      await animateEvents(healAlly(state, unit, clicked));
      ui.busy = false;
      await afterAction();
      return;
    }
    if (mode === 'selected') {
      const node = ui.reachable && ui.reachable.get(key(tile.x, tile.y));
      if (node && (node.x !== unit.x || node.y !== unit.y)) {
        ui.busy = true;
        await animateEvents(moveUnit(state, unit, node));
        ui.busy = false;
        mode = 'target';
        ui.cursor = { x: unit.x, y: unit.y };
        const foes = targetsFrom(unit, unit.x, unit.y);
        ui.hint = foes.length
          ? 'Click a red-bracketed enemy to strike, ★ for ' + classOf(unit).ability.name + ', or Wait.'
          : 'No enemy in range — ★ for ' + classOf(unit).ability.name + ', or Wait [Space].';
        refreshSelection();
        return;
      }
      if (clicked === unit) { mode = 'target'; refreshSelection(); return; }
    }
    if (clicked && clicked.team === 'hero' && !clicked.acted && clicked !== unit) {
      select(clicked);
      return;
    }
    if (mode === 'target' && clicked === unit) { await doWait(unit); return; }
    deselect();
    return;
  }

  if (clicked && clicked.team === 'hero' && !clicked.acted) select(clicked);
  else if (clicked) {
    ui.hoverUnit = clicked;
    ui.hint = clicked.name + ' the ' + classOf(clicked).label + ' — HP ' + clicked.hp + '/' + clicked.maxHp + '.';
    refreshSelection();
  }
}

canvas.addEventListener('pointermove', (event) => {
  const pos = canvasPos(event);
  hoverTile = tileAtPixel(pos.x, pos.y);
  if (hoverTile) {
    ui.cursor = hoverTile;
    ui.hoverUnit = unitAt(ui.state, hoverTile.x, hoverTile.y);
  }
  if (ui.screen === 'battle' && !ui.busy) refreshSelection();
});

canvas.addEventListener('pointerdown', async (event) => {
  startAudio();
  const pos = canvasPos(event);
  if (ui.screen === 'title') { startChapter(0); return; }
  if (ui.screen === 'intro') { beginBattle(); return; }
  if (ui.screen === 'help') { ui.screen = returnScreen; return; }
  if (ui.screen === 'pause') { ui.screen = 'battle'; return; }
  if (ui.screen === 'end') {
    if (ui.state.over === 'victory' && ui.state.chapterIndex < CHAPTERS.length - 1) {
      startChapter(ui.state.chapterIndex + 1);
    } else if (ui.state.over === 'victory') startChapter(0);
    else startChapter(ui.state.chapterIndex);
    return;
  }
  // battle screen buttons
  for (const b of BUTTONS) {
    if (!inRect(pos.x, pos.y, b)) continue;
    if (b.id === 'end') { await endTurn(); return; }
    if (b.id === 'threat') {
      ui.showThreat = !ui.showThreat;
      ui.threat = ui.showThreat ? threatTiles(ui.state, 'foe') : null;
      sfx.select();
      return;
    }
    if (b.id === 'help') { returnScreen = 'battle'; ui.screen = 'help'; return; }
    if (b.id === 'pause') { ui.screen = 'pause'; return; }
    if (b.id === 'mute') { ui.muted = toggleMute(); return; }
  }
  if (ui.selected && ui.state.phase === 'player' && !ui.busy) {
    if (inRect(pos.x, pos.y, ABILITY_CHIP)) { await triggerAbility(); return; }
    if (inRect(pos.x, pos.y, WAIT_CHIP)) { await doWait(ui.selected); return; }
  }
  const tile = tileAtPixel(pos.x, pos.y);
  if (tile) await handleTileClick(tile);
});

async function triggerAbility() {
  const unit = ui.selected;
  if (!unit || unit.cd > 0) { sfx.cancel(); return; }
  const targets = abilityTargets(ui.state, unit);
  if (!targets.length) {
    ui.hint = classOf(unit).ability.name + ' has no target in range.';
    sfx.cancel();
    return;
  }
  if (targets[0].kind === 'self') { await doAbility(unit, targets[0]); return; }
  mode = 'ability';
  ui.hint = 'Aim ' + classOf(unit).ability.name + ': ' + classOf(unit).ability.text + '. Click a red bracket.';
  sfx.select();
  refreshSelection();
}

window.addEventListener('keydown', async (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  startAudio();
  if (ui.screen === 'title' && (k === 'enter' || k === ' ')) { startChapter(0); return; }
  if (ui.screen === 'intro' && (k === 'enter' || k === ' ')) { beginBattle(); return; }
  if (ui.screen === 'help' && (k === 'h' || k === 'escape')) { ui.screen = returnScreen; return; }
  if (ui.screen === 'end' && k === 'enter') {
    canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 0, clientY: 0 }));
    return;
  }
  if (k === 'm') { ui.muted = toggleMute(); return; }
  if (k === 'h') { returnScreen = ui.screen === 'pause' ? 'battle' : ui.screen; ui.screen = 'help'; return; }
  if (ui.screen !== 'battle' && ui.screen !== 'pause') return;
  if (k === 'p') { ui.screen = ui.screen === 'pause' ? 'battle' : 'pause'; return; }
  if (ui.screen === 'pause') {
    if (k === 'r') startChapter(ui.state.chapterIndex);
    return;
  }
  if (ui.busy) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: null, arrowright: [1, 0], d: [1, 0] };
  if (k === 'a') { await triggerAbility(); return; }
  if (moves[k]) {
    ui.cursor = {
      x: Math.max(0, Math.min(13, ui.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(9, ui.cursor.y + moves[k][1])),
    };
    hoverTile = ui.cursor;
    ui.hoverUnit = unitAt(ui.state, ui.cursor.x, ui.cursor.y);
    refreshSelection();
    return;
  }
  if (k === 'enter') { await handleTileClick(ui.cursor); return; }
  if (k === 'escape') { deselect(); return; }
  if (k === ' ') { if (ui.selected) await doWait(ui.selected); return; }
  if (k === 'e') { await endTurn(); return; }
  if (k === 't') {
    ui.showThreat = !ui.showThreat;
    ui.threat = ui.showThreat ? threatTiles(ui.state, 'foe') : null;
    return;
  }
  if (k === 'tab') {
    event.preventDefault();
    const ready = living(ui.state, 'hero').filter(u => !u.acted);
    if (!ready.length) return;
    const idx = ui.selected ? ready.indexOf(ui.selected) : -1;
    select(ready[(idx + 1) % ready.length]);
  }
});

// ---- render loop ---------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  for (const p of ui.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt * 1.4;
  }
  ui.particles = ui.particles.filter(p => p.life > 0);
  for (const f of ui.floaters) { f.y -= 42 * dt; f.life -= dt * 0.85; }
  ui.floaters = ui.floaters.filter(f => f.life > 0);
  for (const s of ui.slashes) s.life -= dt * 2.2;
  ui.slashes = ui.slashes.filter(s => s.life > 0);
  if (ui.banner) ui.banner.life -= dt * 0.62;
  if (ui.shake > 0) ui.shake = Math.max(0, ui.shake - dt * 26);

  if (ui.screen === 'title') drawTitle(ctx, ui, now);
  else if (ui.screen === 'intro') drawChapterIntro(ctx, ui, now);
  else if (ui.screen === 'help') drawHelp(ctx, ui, now);
  else if (ui.screen === 'pause') drawPause(ctx, ui, now);
  else if (ui.screen === 'end') drawEnd(ctx, ui, now);
  else {
    drawBattle(ctx, ui, now);
    drawActionChips();
  }
  requestAnimationFrame(frame);
}

function drawActionChips() {
  if (!ui.selected || ui.state.phase !== 'player' || ui.busy || ui.state.over) return;
  const unit = ui.selected;
  const ability = classOf(unit).ability;
  const ready = unit.cd === 0;
  ctx.fillStyle = ready ? '#7c3aed' : 'rgba(90,90,90,0.85)';
  ctx.beginPath(); ctx.roundRect(ABILITY_CHIP.x, ABILITY_CHIP.y, ABILITY_CHIP.w, ABILITY_CHIP.h, 11); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.font = '900 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
  ctx.fillText('★ ' + ability.name + (ready ? '  [A]' : '  (' + unit.cd + ')'),
    ABILITY_CHIP.x + ABILITY_CHIP.w / 2, ABILITY_CHIP.y + ABILITY_CHIP.h / 2 + 1);
  ctx.fillStyle = '#17301f';
  ctx.beginPath(); ctx.roundRect(WAIT_CHIP.x, WAIT_CHIP.y, WAIT_CHIP.w, WAIT_CHIP.h, 11); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillText('WAIT  [Space]', WAIT_CHIP.x + WAIT_CHIP.w / 2, WAIT_CHIP.y + WAIT_CHIP.h / 2 + 1);
  void PX; void PW;
}

// Test hooks: headless checks drive the real game through these plus
// genuine pointer/keyboard events, and stage mid-battle scenes for the
// screenshots (always rendered by the game's own drawing code).
window.__tacticsTest = {
  ui, startChapter, beginBattle, select, endTurn,
  get mode() { return mode; },
  setHover(x, y) { hoverTile = { x, y }; ui.cursor = { x, y }; refreshSelection(); },
  stageCover() {
    startChapter(0); beginBattle();
    const s = ui.state;
    s.turn = 3;
    const place = (name, x, y, hp) => {
      const u = s.units.find(v => v.name === name);
      u.x = x; u.y = y; if (hp) u.hp = hp;
      return u;
    };
    place('Bram', 6, 4, 29); place('Sella', 6, 2, 24); place('Pip', 5, 6, 22);
    place('Ondine', 5, 3, 18); place('Mira', 4, 5, 24); place('Tomas', 6, 6, 21);
    place('Ghor', 9, 4, 26); place('Durn', 9, 5, 31); place('Ruk', 10, 3, 21);
    place('Fang', 9, 7, 14); place('Mogg', 11, 5, 38); place('Vex', 11, 4, 21);
    const foe = s.units.find(v => v.name === 'Snap'); foe.hp = 0; foe.alive = false;
    const ila = s.units.find(v => v.name === 'Ila'); ila.x = 12; ila.y = 6;
    s.log.push('Bram holds the bridgehead.', 'Ondine scorches Fang for 9.', 'Your phase — strike now!');
    const pip = s.units.find(v => v.name === 'Pip');
    select(pip);
    hoverTile = { x: 9, y: 5 }; ui.cursor = { x: 9, y: 5 };
    // Archer at (5,6) shooting Durn (9,5) is out of range; anchor the
    // forecast from a reachable square instead, as a hover would.
    hoverTile = { x: 7, y: 5 }; ui.cursor = { x: 7, y: 5 };
    refreshSelection();
    const durn = s.units.find(v => v.name === 'Durn');
    const saved = { x: pip.x, y: pip.y };
    pip.x = 7; pip.y = 5;
    ui.forecast = { attacker: pip, defender: durn, data: forecast(s, pip, durn) };
    pip.x = saved.x; pip.y = saved.y;
    ui.hint = 'Pip the Archer — blue move, orange range, forecast vs Durn. Click to strike!';
    ui.banner = null;
  },
  stageFireball() {
    this.stageCover();
    const s = ui.state;
    const ondine = s.units.find(v => v.name === 'Ondine');
    ondine.x = 7; ondine.y = 3;
    select(ondine);
    mode = 'ability';
    hoverTile = { x: 9, y: 4 }; ui.cursor = { x: 9, y: 4 };
    refreshSelection();
    const c = tileCenter(9, 4);
    burst(c.x, c.y, ['#ff7b00', '#ffd60a', '#d92b3a', '#ffffff'], 60, 240);
    floater(c.x, c.y - 48, '-12', '#ff7b00', 34);
    floater(c.x + 60, c.y - 30, 'BURNING', '#ffd60a', 20);
    ui.shake = 6;
    ui.hint = 'Ondine casts Fireball — splash damage and Burning on the bridge guard!';
  },
  stageEnemy() {
    this.stageCover();
    ui.state.phase = 'enemy';
    deselect();
    showBanner('ENEMY PHASE', 'The raiders move…', '#b3001b');
    ui.banner.life = 2.2;
    ui.hint = 'Enemy phase — the raiders advance on the bridge.';
    const ghor = ui.state.units.find(v => v.name === 'Ghor');
    const c = tileCenter(ghor.x, ghor.y);
    burst(c.x, c.y, ['#ff7a6b', '#ffd60a'], 18, 120);
  },
  stageVictory() {
    startChapter(0); beginBattle();
    const s = ui.state;
    s.turn = 6;
    for (const foe of s.units.filter(u => u.team === 'foe')) { foe.hp = 0; foe.alive = false; }
    s.units.find(u => u.name === 'Bram').hp = 17;
    s.units.find(u => u.name === 'Tomas').hp = 12;
    s.over = 'victory';
    s.log.push('Karsk\'s raiders break and flee!', 'The bridge is ours.');
    ui.banner = null;
    ui.hint = 'Victory — the bridge is ours. Next chapter awaits.';
    ui.screen = 'end';
  },
};

refreshSelection();
requestAnimationFrame(frame);
void CLASSES;
