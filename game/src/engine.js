// Sunspire Tactics — the battle engine: movement, combat forecasts,
// status effects, abilities and the enemy AI. No DOM, no drawing:
// the same code runs in the browser and in headless AI-vs-AI tests.

import { BOARD_W, BOARD_H, TERRAIN, CLASSES, CHAPTERS, triangleEdge } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;

function nextRandom(state) {
  // mulberry32, kept inside the state so a battle is fully reproducible.
  state.rng = (state.rng + 0x6D2B79F5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let unitSeq = 0;
function makeUnit([cls, name, x, y], team) {
  const c = CLASSES[cls];
  return {
    id: ++unitSeq, cls, name, team, x, y,
    hp: c.hp, maxHp: c.hp, acted: false, movedTiles: 0, cd: 0,
    status: { burn: 0, stun: 0, slow: 0, shield: 0 }, alive: true,
  };
}

export function newBattle(chapterIndex, seed = 1234567) {
  const chapter = CHAPTERS[chapterIndex];
  const state = {
    chapterIndex, chapter, turn: 1, phase: 'player', over: null,
    rng: seed >>> 0, log: [], units: [],
  };
  for (const h of chapter.heroes) state.units.push(makeUnit(h, 'hero'));
  for (const f of chapter.foes) state.units.push(makeUnit(f, 'foe'));
  state.log.push(chapter.title + ' — ' + chapter.objective + '.');
  return state;
}

export const living = (state, team) => state.units.filter(u => u.alive && (!team || u.team === team));
export const unitAt = (state, x, y) => state.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const terrainAt = (state, x, y) => TERRAIN[state.chapter.map[y][x]];
export const classOf = (unit) => CLASSES[unit.cls];

// Initiative order shown in the turn-order strip: fastest first,
// heroes win ties so the player can plan around it.
export function turnOrder(state) {
  return living(state).slice().sort((a, b) =>
    classOf(b).spd - classOf(a).spd || (a.team === b.team ? a.id - b.id : a.team === 'hero' ? -1 : 1));
}

export function movePoints(unit) {
  const base = classOf(unit).move;
  return unit.status.slow > 0 ? Math.ceil(base / 2) : base;
}

// Dijkstra over terrain costs. Enemy tiles block; ally tiles can be
// passed through but not stopped on. Returns Map key -> {x,y,cost,path}.
export function reachableTiles(state, unit) {
  const budget = movePoints(unit);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const step = terrainAt(state, x, y).cost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Every tile a unit could strike from a given square (its weapon range ring).
export function rangeRing(unit, x, y, range = classOf(unit).range) {
  const tiles = [];
  for (let ty = 0; ty < BOARD_H; ty++) for (let tx = 0; tx < BOARD_W; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= range[0] && d <= range[1]) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// Tiles threatened by a whole team next phase: move reach plus weapon ring.
// This is what makes positioning matter — the UI can paint it on demand.
export function threatTiles(state, team) {
  const set = new Set();
  for (const unit of living(state, team)) {
    for (const node of reachableTiles(state, unit).values()) {
      for (const t of rangeRing(unit, node.x, node.y)) set.add(key(t.x, t.y));
    }
  }
  return set;
}

function effectiveDef(state, unit) {
  let def = classOf(unit).def + terrainAt(state, unit.x, unit.y).def;
  if (unit.status.shield > 0) def += 6;
  if (unit.status.burn > 0) def -= 2;
  return Math.max(0, def);
}

function strikeStats(state, attacker, defender, opts = {}) {
  const a = classOf(attacker), d = classOf(defender);
  const edge = triangleEdge(attacker.cls, defender.cls);
  let atk = a.atk + edge * 2 + (opts.atkBonus || 0);
  if (opts.id === 'charge') atk += attacker.movedTiles;
  let dmg = opts.ignoreDef ? atk : atk - effectiveDef(state, defender);
  if (opts.mult) dmg = Math.floor(dmg * opts.mult);
  dmg = Math.max(1, dmg);
  const avo = terrainAt(state, defender.x, defender.y).avo;
  const hit = Math.max(30, Math.min(100, a.hit + edge * 10 + (opts.hitBonus || 0) - avo - Math.max(0, d.spd - a.spd)));
  const crit = Math.max(0, Math.min(60, a.crit + (opts.critBonus || 0)));
  const strikes = a.spd - d.spd >= 4 && !opts.single ? 2 : 1;
  return { dmg, hit, crit, strikes, edge };
}

// The forecast panel's numbers: damage, hit, crit, doubles and the counter.
export function forecast(state, attacker, defender, opts = {}) {
  const mine = strikeStats(state, attacker, defender, opts);
  const d = dist(attacker, defender);
  const [lo, hi] = classOf(defender).range;
  let counter = null;
  if (!opts.noCounter && defender.alive && d >= lo && d <= hi) {
    counter = strikeStats(state, defender, attacker, {});
  }
  const expected = mine.dmg * mine.strikes * mine.hit / 100;
  return { ...mine, counter, expected, kills: mine.dmg * mine.strikes >= defender.hp };
}

function applyDamage(state, target, amount, events, kind) {
  target.hp = Math.max(0, target.hp - amount);
  events.push({ type: 'damage', unit: target, amount, kind, hpAfter: target.hp });
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    events.push({ type: 'death', unit: target });
    state.log.push(target.name + ' falls!');
  }
}

function rollStrike(state, attacker, defender, opts, events) {
  const stats = strikeStats(state, attacker, defender, opts);
  for (let i = 0; i < stats.strikes && defender.alive; i++) {
    const roll = nextRandom(state) * 100;
    if (roll >= stats.hit) {
      events.push({ type: 'miss', unit: defender, by: attacker, why: terrainAt(state, defender.x, defender.y).avo > 0 ? 'cover' : 'dodge' });
      state.log.push(attacker.name + ' misses ' + defender.name + '.');
      continue;
    }
    const crit = nextRandom(state) * 100 < stats.crit;
    const dmg = crit ? stats.dmg * 2 : stats.dmg;
    events.push({ type: 'strike', from: attacker, to: defender, crit, ability: opts.id || null });
    applyDamage(state, defender, dmg, events, crit ? 'crit' : 'hit');
    state.log.push(attacker.name + (crit ? ' crits ' : ' hits ') + defender.name + ' for ' + dmg + '.');
    if (opts.applyStatus && defender.alive) {
      defender.status[opts.applyStatus] = Math.max(defender.status[opts.applyStatus], 2);
      events.push({ type: 'status', unit: defender, status: opts.applyStatus });
    }
  }
}

// A normal attack plus the defender's counterattack, if it can reach.
export function attack(state, attacker, defender, opts = {}) {
  const events = [];
  rollStrike(state, attacker, defender, opts, events);
  const d = dist(attacker, defender);
  const [lo, hi] = classOf(defender).range;
  if (!opts.noCounter && defender.alive && attacker.alive && d >= lo && d <= hi) {
    events.push({ type: 'counter', unit: defender });
    rollStrike(state, defender, attacker, {}, events);
  }
  attacker.acted = true;
  checkEnd(state, events);
  return events;
}

export function healAlly(state, healer, target) {
  const events = [];
  const amount = Math.min(target.maxHp - target.hp, 15);
  target.hp += amount;
  events.push({ type: 'heal', unit: target, amount, by: healer });
  state.log.push(healer.name + ' mends ' + target.name + ' for ' + amount + '.');
  healer.acted = true;
  return events;
}

export function moveUnit(state, unit, node) {
  const events = [{ type: 'move', unit, path: node.path }];
  unit.x = node.x; unit.y = node.y;
  unit.movedTiles = node.path.length - 1;
  return events;
}

// What an ability can be aimed at right now: {kind:'self'|'foe'|'tile', ...}
export function abilityTargets(state, unit) {
  const ability = classOf(unit).ability;
  if (unit.cd > 0) return [];
  const foes = living(state, unit.team === 'hero' ? 'foe' : 'hero');
  switch (ability.id) {
    case 'bulwark': case 'radiance': case 'quake':
      return [{ kind: 'self', x: unit.x, y: unit.y }];
    case 'fireball': {
      const tiles = [];
      for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= 1 && d <= 3) tiles.push({ kind: 'tile', x, y });
      }
      return tiles;
    }
    case 'volley': case 'hail':
      return foes.filter(f => { const d = dist(unit, f); return d >= 2 && d <= 4; })
        .map(f => ({ kind: 'foe', unit: f, x: f.x, y: f.y }));
    default: {
      const [lo, hi] = classOf(unit).range;
      return foes.filter(f => { const d = dist(unit, f); return d >= lo && d <= hi; })
        .map(f => ({ kind: 'foe', unit: f, x: f.x, y: f.y }));
    }
  }
}

export function useAbility(state, unit, target) {
  const ability = classOf(unit).ability;
  const events = [{ type: 'ability', unit, ability: ability.id, x: target.x, y: target.y }];
  unit.cd = ability.cd;
  state.log.push(unit.name + ' uses ' + ability.name + '!');
  const foes = living(state, unit.team === 'hero' ? 'foe' : 'hero');
  switch (ability.id) {
    case 'bulwark':
      unit.status.shield = 2;
      events.push({ type: 'status', unit, status: 'shield' });
      break;
    case 'radiance':
      for (const ally of living(state, unit.team)) {
        if (dist(unit, ally) <= 2 && ally.hp < ally.maxHp) {
          const amount = Math.min(ally.maxHp - ally.hp, 12);
          ally.hp += amount;
          events.push({ type: 'heal', unit: ally, amount, by: unit });
        }
      }
      break;
    case 'quake':
      for (const foe of foes) if (dist(unit, foe) === 1) {
        applyDamage(state, foe, 8, events, 'hit');
        if (foe.alive) { foe.status.stun = 2; events.push({ type: 'status', unit: foe, status: 'stun' }); }
      }
      break;
    case 'fireball': {
      const blast = [{ x: target.x, y: target.y },
        { x: target.x + 1, y: target.y }, { x: target.x - 1, y: target.y },
        { x: target.x, y: target.y + 1 }, { x: target.x, y: target.y - 1 }];
      for (const tile of blast) {
        const victim = unitAt(state, tile.x, tile.y);
        if (!victim || victim === unit) continue;
        const full = tile.x === target.x && tile.y === target.y;
        applyDamage(state, victim, full ? 12 : 7, events, 'fire');
        if (victim.alive) { victim.status.burn = 2; events.push({ type: 'status', unit: victim, status: 'burn' }); }
      }
      break;
    }
    case 'pierce': rollStrike(state, unit, target.unit, { id: 'pierce', ignoreDef: true, mult: 1.3, single: true }, events); break;
    case 'smash': rollStrike(state, unit, target.unit, { id: 'smash', mult: 1.4, single: true }, events); break;
    case 'charge': rollStrike(state, unit, target.unit, { id: 'charge', single: true, applyStatus: 'stun' }, events); break;
    case 'rend': rollStrike(state, unit, target.unit, { id: 'rend', applyStatus: 'slow' }, events); break;
    case 'hexbolt': rollStrike(state, unit, target.unit, { id: 'hexbolt', applyStatus: 'burn' }, events); break;
    case 'volley': rollStrike(state, unit, target.unit, { id: 'volley', hitBonus: 20, single: true }, events); break;
    case 'hail': rollStrike(state, unit, target.unit, { id: 'hail', single: true }, events); break;
  }
  unit.acted = true;
  checkEnd(state, events);
  return events;
}

export function checkEnd(state, events = []) {
  if (state.over) return state.over;
  if (living(state, 'foe').length === 0) state.over = 'victory';
  else if (living(state, 'hero').length === 0) state.over = 'defeat';
  if (state.over) events.push({ type: 'end', result: state.over });
  return state.over;
}

// Phase change: burn ticks, villages mend, cooldowns cool, stuns skip.
export function startPhase(state, team) {
  const events = [{ type: 'phase', team, turn: state.turn }];
  state.phase = team;
  const side = team === 'player' ? 'hero' : 'foe';
  for (const unit of living(state, side)) {
    unit.acted = false;
    unit.movedTiles = 0;
    if (unit.cd > 0) unit.cd--;
    if (unit.status.shield > 0) unit.status.shield--;
    if (unit.status.burn > 0) {
      unit.status.burn--;
      applyDamage(state, unit, 3, events, 'burn');
      state.log.push(unit.name + ' burns for 3.');
    }
    if (!unit.alive) continue;
    const heal = terrainAt(state, unit.x, unit.y).heal;
    if (heal > 0 && unit.hp < unit.maxHp) {
      const amount = Math.min(unit.maxHp - unit.hp, heal);
      unit.hp += amount;
      events.push({ type: 'heal', unit, amount, by: null });
    }
    if (unit.status.stun > 0) {
      unit.status.stun--;
      unit.acted = true;
      events.push({ type: 'stunned', unit });
      state.log.push(unit.name + ' is stunned and cannot act.');
    }
    if (unit.status.slow > 0) unit.status.slow--;
  }
  checkEnd(state, events);
  return events;
}

export function endPhase(state) {
  if (state.phase === 'player') return startPhase(state, 'enemy');
  state.turn++;
  return startPhase(state, 'player');
}

// ---- Enemy AI ------------------------------------------------------------
// Scores every (destination, action) pair by expected damage, kill value,
// terrain safety and how exposed the square is to the other team, then
// plays the best one. The same brain drives both sides in simulations.

function exposure(state, unit, x, y) {
  let risk = 0;
  const foes = living(state, unit.team === 'hero' ? 'foe' : 'hero');
  for (const foe of foes) {
    const reach = movePoints(foe) + classOf(foe).range[1];
    const d = Math.abs(foe.x - x) + Math.abs(foe.y - y);
    if (d <= reach) risk += Math.max(0, classOf(foe).atk - classOf(unit).def) * 0.16;
  }
  return risk;
}

export function aiActUnit(state, unit) {
  const events = [];
  if (!unit.alive || unit.acted || state.over) return events;
  const foes = living(state, unit.team === 'hero' ? 'foe' : 'hero');
  const allies = living(state, unit.team);
  if (!foes.length) return events;
  const reach = reachableTiles(state, unit);
  let best = null;

  const consider = (score, plan) => { if (!best || score > best.score) best = { score, plan }; };

  for (const node of reach.values()) {
    const savedX = unit.x, savedY = unit.y, savedMoved = unit.movedTiles;
    unit.x = node.x; unit.y = node.y; unit.movedTiles = node.path.length - 1;
    const safety = terrainAt(state, node.x, node.y).def * 1.5
      + terrainAt(state, node.x, node.y).avo * 0.05
      - exposure(state, unit, node.x, node.y) * (unit.hp < unit.maxHp * 0.4 ? 1.6 : 0.7);
    const nearest = Math.min(...foes.map(f => dist(unit, f)));

    // Plain attacks from here.
    const [lo, hi] = classOf(unit).range;
    for (const foe of foes) {
      const d = dist(unit, foe);
      if (d < lo || d > hi) continue;
      const f = forecast(state, unit, foe);
      let score = 30 + f.expected * 2.4 + safety * 0.6;
      if (f.kills) score += 40;
      if (f.counter) score -= f.counter.dmg * f.counter.strikes * f.counter.hit / 100 * 1.2;
      if (classOf(foe).healer) score += 8;
      consider(score, { node, action: 'attack', target: foe });
    }
    // Abilities from here.
    if (unit.cd === 0) {
      for (const t of abilityTargets(state, unit)) {
        if (t.kind === 'foe') {
          const f = forecast(state, unit, t.unit, { single: true });
          consider(f.expected * 2 + 14 + safety + (f.kills ? 40 : 0), { node, action: 'ability', target: t });
        } else if (t.kind === 'tile') {
          let splash = 0;
          for (const foe of foes) if (Math.abs(foe.x - t.x) + Math.abs(foe.y - t.y) <= 1) splash += 12;
          for (const ally of allies) if (ally !== unit && Math.abs(ally.x - t.x) + Math.abs(ally.y - t.y) <= 1) splash -= 16;
          if (splash > 0) consider(splash * 1.6 + safety, { node, action: 'ability', target: t });
        } else if (classOf(unit).ability.id === 'radiance') {
          const wounded = allies.filter(a => dist(unit, a) <= 2 && a.hp < a.maxHp - 4).length;
          if (wounded) consider(wounded * 16 + safety, { node, action: 'ability', target: t });
        } else if (classOf(unit).ability.id === 'bulwark') {
          if (nearest <= 5) consider(10 + safety, { node, action: 'ability', target: t });
        } else if (classOf(unit).ability.id === 'quake') {
          const adjacent = foes.filter(f => dist(unit, f) === 1).length;
          if (adjacent) consider(adjacent * 22 + safety, { node, action: 'ability', target: t });
        }
      }
    }
    // Cleric mending.
    if (classOf(unit).healer) {
      for (const ally of allies) {
        if (ally === unit || ally.hp >= ally.maxHp) continue;
        const d = dist(unit, ally);
        if (d >= 1 && d <= 2) consider((ally.maxHp - ally.hp) * 1.8 + safety, { node, action: 'heal', target: ally });
      }
    }
    // Just advancing toward the fight.
    consider(-nearest * 3.2 + safety * 0.5 + node.cost * 0.4, { node, action: 'wait' });
    unit.x = savedX; unit.y = savedY; unit.movedTiles = savedMoved;
  }

  if (!best) { unit.acted = true; return events; }
  const { node, action, target } = best.plan;
  if (node.x !== unit.x || node.y !== unit.y) events.push(...moveUnit(state, unit, node));
  if (action === 'attack' && target.alive) events.push(...attack(state, unit, target));
  else if (action === 'ability') events.push(...useAbility(state, unit, target));
  else if (action === 'heal' && target.alive) events.push(...healAlly(state, unit, target));
  else unit.acted = true;
  return events;
}

// One AI unit at a time (the UI animates between calls).
export function aiStep(state, team) {
  const next = turnOrder(state).find(u => u.team === team && !u.acted);
  if (!next || state.over) return null;
  return aiActUnit(state, next);
}

export function aiTakePhase(state, team) {
  const events = [];
  let guard = 0;
  while (!state.over && guard++ < 40) {
    const step = aiStep(state, team);
    if (!step) break;
    events.push(...step);
  }
  return events;
}

// Headless proof a chapter can be finished: both sides played by the AI.
export function simulateBattle(chapterIndex, seed) {
  const state = newBattle(chapterIndex, seed);
  let phases = 0;
  while (!state.over && phases++ < 120) {
    aiTakePhase(state, state.phase === 'player' ? 'hero' : 'foe');
    if (!state.over) endPhase(state);
  }
  return {
    result: state.over || 'draw', turns: state.turn,
    heroesLeft: living(state, 'hero').length, foesLeft: living(state, 'foe').length,
  };
}
