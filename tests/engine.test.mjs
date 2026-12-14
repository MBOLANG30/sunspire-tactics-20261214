// Sunspire Tactics — headless engine tests (node --test tests/engine.test.mjs).
// The engine is pure, so whole battles can be simulated AI-vs-AI here
// exactly as they run in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../game/src/data.js';
import {
  newBattle, reachableTiles, forecast, turnOrder, simulateBattle,
} from '../game/src/engine.js';

test('every chapter map is 14x10 with both armies placed', () => {
  for (const chapter of CHAPTERS) {
    assert.equal(chapter.map.length, 10);
    for (const row of chapter.map) assert.equal(row.length, 14);
    assert.equal(chapter.heroes.length, 6);
    assert.ok(chapter.foes.length >= 8);
  }
});

test('movement respects terrain and the river blocks', () => {
  const state = newBattle(0, 7);
  const bram = state.units.find(u => u.name === 'Bram');
  const reach = reachableTiles(state, bram);
  assert.ok(reach.size > 10);
  for (const node of reach.values()) {
    assert.notEqual(state.chapter.map[node.y][node.x], 'R');
  }
});

test('forecast reports damage, hit, crit and counter', () => {
  const state = newBattle(0, 7);
  const bram = state.units.find(u => u.name === 'Bram');
  const ghor = state.units.find(u => u.name === 'Ghor');
  bram.x = ghor.x - 1; bram.y = ghor.y;
  const f = forecast(state, bram, ghor);
  assert.ok(f.dmg > 0 && f.hit >= 30 && f.hit <= 100 && f.crit >= 0);
  assert.ok(f.counter && f.counter.dmg > 0);
});

test('turn order is fastest first', () => {
  const state = newBattle(0, 7);
  const order = turnOrder(state);
  assert.equal(order[0].name, 'Fang'); // Dusk Wolf, SPD 11
  assert.equal(order.length, state.units.length);
});

test('AI-vs-AI finishes every chapter with a result', () => {
  for (let chapter = 0; chapter < 3; chapter++) {
    for (const seed of [1, 42, 20261214]) {
      const result = simulateBattle(chapter, seed);
      assert.ok(result.result === 'victory' || result.result === 'defeat',
        'chapter ' + (chapter + 1) + ' seed ' + seed + ' ended: ' + result.result);
      assert.ok(result.turns <= 15);
    }
  }
});
