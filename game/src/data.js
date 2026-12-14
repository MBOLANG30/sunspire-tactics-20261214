// Sunspire Tactics — unit classes, terrain rules and the three chapters.
// Everything the battle engine needs to know about the world lives here,
// so engine.js can stay a pure rules machine with no drawing code.

export const BOARD_W = 14;
export const BOARD_H = 10;

// Terrain legend for the chapter maps below.
// cost: movement points to enter (Infinity = impassable)
// def:  damage soaked while standing here   avo: hit-chance penalty for attackers
// heal: HP restored at the start of the owner's phase
export const TERRAIN = {
  '.': { name: 'Meadow',   cost: 1,        def: 0, avo: 0,  heal: 0 },
  '-': { name: 'Road',     cost: 1,        def: 0, avo: 0,  heal: 0 },
  'F': { name: 'Pinewood', cost: 2,        def: 1, avo: 20, heal: 0 },
  'H': { name: 'Highland', cost: 2,        def: 1, avo: 10, heal: 0 },
  'B': { name: 'Bridge',   cost: 1,        def: 0, avo: 0,  heal: 0 },
  'R': { name: 'River',    cost: Infinity, def: 0, avo: 0,  heal: 0 },
  'M': { name: 'Crag',     cost: Infinity, def: 0, avo: 0,  heal: 0 },
  'T': { name: 'Bastion',  cost: 1,        def: 3, avo: 15, heal: 3 },
  'V': { name: 'Village',  cost: 1,        def: 1, avo: 10, heal: 5 },
};

// Unit classes. range is [min, max] in Manhattan tiles.
// ability: the one special move each class carries (cooldown in own phases).
export const CLASSES = {
  knight:  { label: 'Knight',   glyph: 'sword',  hp: 34, atk: 11, def: 6, spd: 5,  move: 4, range: [1, 1], hit: 90, crit: 5,
             ability: { id: 'bulwark', name: 'Bulwark', cd: 3, text: '+6 DEF until next phase, taunts nearby foes' } },
  lancer:  { label: 'Lancer',   glyph: 'spear',  hp: 28, atk: 10, def: 4, spd: 7,  move: 5, range: [1, 1], hit: 92, crit: 10,
             ability: { id: 'pierce', name: 'Piercing Lunge', cd: 3, text: 'Strike ignoring all DEF, 130% damage' } },
  archer:  { label: 'Archer',   glyph: 'bow',    hp: 22, atk: 10, def: 2, spd: 8,  move: 5, range: [2, 3], hit: 88, crit: 15,
             ability: { id: 'volley', name: 'Sky Volley', cd: 3, text: 'Shoot at range 2-4 with +20 hit' } },
  mage:    { label: 'Pyromancer', glyph: 'flame', hp: 20, atk: 13, def: 1, spd: 6, move: 4, range: [1, 2], hit: 85, crit: 10,
             ability: { id: 'fireball', name: 'Fireball', cd: 3, text: 'Blast a tile and its neighbours, sets Burning' } },
  cleric:  { label: 'Cleric',   glyph: 'sun',    hp: 24, atk: 7,  def: 3, spd: 7,  move: 5, range: [1, 2], hit: 90, crit: 0, healer: true,
             ability: { id: 'radiance', name: 'Radiance', cd: 3, text: 'Heal every ally within 2 tiles for 12' } },
  rider:   { label: 'Sunrider', glyph: 'horse',  hp: 27, atk: 11, def: 3, spd: 10, move: 7, range: [1, 1], hit: 90, crit: 12,
             ability: { id: 'charge', name: 'Sun Charge', cd: 3, text: '+1 damage per tile moved this turn, stuns' } },
  brute:   { label: 'Brute',    glyph: 'axe',    hp: 38, atk: 13, def: 3, spd: 4,  move: 4, range: [1, 1], hit: 80, crit: 10,
             ability: { id: 'smash', name: 'Smash', cd: 3, text: 'Heavy blow, 140% damage' } },
  wolf:    { label: 'Dusk Wolf', glyph: 'fang',  hp: 20, atk: 9,  def: 1, spd: 11, move: 7, range: [1, 1], hit: 92, crit: 15,
             ability: { id: 'rend', name: 'Rend', cd: 3, text: 'Bite that leaves the target Slowed' } },
  hexer:   { label: 'Hexer',    glyph: 'moon',   hp: 21, atk: 12, def: 1, spd: 6,  move: 4, range: [1, 2], hit: 86, crit: 8,
             ability: { id: 'hexbolt', name: 'Hexbolt', cd: 3, text: 'Bolt that Burns and slows its victim' } },
  slinger: { label: 'Slinger',  glyph: 'stone',  hp: 21, atk: 9,  def: 2, spd: 8,  move: 5, range: [2, 3], hit: 86, crit: 10,
             ability: { id: 'hail', name: 'Stone Hail', cd: 3, text: 'Long shot at range 2-4' } },
  warlord: { label: 'Warlord',  glyph: 'crown',  hp: 52, atk: 15, def: 6, spd: 6,  move: 4, range: [1, 1], hit: 88, crit: 10, boss: true,
             ability: { id: 'quake', name: 'Quake', cd: 3, text: 'Slam that stuns everyone adjacent' } },
};

// Weapon triangle: sword beats axe, axe beats spear, spear beats sword.
// Bows, magic and fangs are neutral. Returns +1 / 0 / -1 for the attacker.
const BEATS = { sword: 'axe', axe: 'spear', spear: 'sword' };
export function triangleEdge(attackerClass, defenderClass) {
  const a = CLASSES[attackerClass].glyph, d = CLASSES[defenderClass].glyph;
  if (BEATS[a] === d) return 1;
  if (BEATS[d] === a) return -1;
  return 0;
}

// Three chapters, each a map that ends: rout the enemy force to win,
// lose every hero (or let the named ward fall) and the chapter is lost.
// Rows are BOARD_H strings of BOARD_W terrain characters.
export const CHAPTERS = [
  {
    title: 'Chapter 1 — The Bridge at Dawn',
    objective: 'Rout the raiders holding the river bridge',
    intro: 'Raiders burned the tollhouse at first light. Cross the bridge, hold the bastion, and drive them from the meadow.',
    map: [
      '....FF..R..FF.',
      '..V...F.R.F...',
      '.....F..R...H.',
      '..H.....R..FF.',
      '--------B-----',
      '....FF..R....T',
      '..F.....R..H..',
      '.....H..R.F...',
      '..V...F.R...FF',
      '....FF..R..M..',
    ],
    heroes: [
      ['knight', 'Bram', 1, 4], ['lancer', 'Sella', 1, 3], ['archer', 'Pip', 0, 5],
      ['mage', 'Ondine', 1, 6], ['cleric', 'Mira', 0, 4], ['rider', 'Tomas', 1, 5],
    ],
    foes: [
      ['brute', 'Ghor', 10, 4], ['slinger', 'Ruk', 11, 3], ['wolf', 'Fang', 10, 6],
      ['brute', 'Mogg', 12, 5], ['hexer', 'Vex', 12, 4], ['wolf', 'Snap', 11, 7],
      ['slinger', 'Ila', 13, 2], ['brute', 'Durn', 9, 5],
    ],
  },
  {
    title: 'Chapter 2 — Pinewood Ambush',
    objective: 'Rout the ambushers in the pines',
    intro: 'The pinewood road is quiet — too quiet. Wolves circle in the trees and hex-fire glints between the trunks.',
    map: [
      'FF..FF....FF.F',
      'F...FF..H..F..',
      '..F....FF....V',
      '.FF.H....FF...',
      '---F--------F-',
      '....FF..H...FF',
      '..V...FF....F.',
      '.F..H....FF...',
      '...FF..F....H.',
      'FF....FF..FF..',
    ],
    heroes: [
      ['knight', 'Bram', 1, 4], ['lancer', 'Sella', 2, 3], ['archer', 'Pip', 0, 3],
      ['mage', 'Ondine', 1, 6], ['cleric', 'Mira', 0, 5], ['rider', 'Tomas', 2, 5],
    ],
    foes: [
      ['wolf', 'Fang', 7, 2], ['wolf', 'Snap', 8, 7], ['hexer', 'Vex', 10, 4],
      ['brute', 'Ghor', 11, 3], ['slinger', 'Ruk', 12, 6], ['wolf', 'Howl', 6, 6],
      ['brute', 'Mogg', 12, 4], ['hexer', 'Nyx', 13, 5], ['slinger', 'Ila', 11, 8],
    ],
  },
  {
    title: 'Chapter 3 — The Sunspire Bastion',
    objective: 'Defeat Warlord Karsk and rout his guard',
    intro: 'Karsk holds the Sunspire bastion above the river. Take the highland, crack the gate guard, and end the raid season.',
    map: [
      '....FF.R...T..',
      '..H....R..FF.T',
      '.....F.R....M.',
      '..V....R..H...',
      '-------B---T--',
      '....F..R...FF.',
      '..H....R..H...',
      '.....F.R....V.',
      '..FF...R..FF..',
      '....M..R....M.',
    ],
    heroes: [
      ['knight', 'Bram', 1, 4], ['lancer', 'Sella', 1, 3], ['archer', 'Pip', 0, 5],
      ['mage', 'Ondine', 1, 6], ['cleric', 'Mira', 0, 4], ['rider', 'Tomas', 2, 5],
    ],
    foes: [
      ['warlord', 'Karsk', 12, 4], ['brute', 'Ghor', 11, 3], ['brute', 'Mogg', 11, 5],
      ['hexer', 'Vex', 13, 3], ['slinger', 'Ruk', 13, 6], ['wolf', 'Fang', 10, 6],
      ['wolf', 'Snap', 10, 2], ['hexer', 'Nyx', 12, 7], ['slinger', 'Ila', 9, 4],
    ],
  },
];

export const STATUS_INFO = {
  burn:   { label: 'Burning', text: 'loses 3 HP and 2 DEF each phase' },
  stun:   { label: 'Stunned', text: 'cannot act next phase' },
  slow:   { label: 'Slowed',  text: 'movement halved next phase' },
  shield: { label: 'Bulwark', text: '+6 DEF until next phase' },
};
