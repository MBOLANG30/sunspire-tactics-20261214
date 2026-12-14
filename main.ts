// Sunspire Tactics — hand-in program for make.fun.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier, byte for byte as the gate
// rebuilds it. Runs under Node 22 with no network and no dependencies.

import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

function copyTree(name: string): void {
  const src = join(here, name);
  const dst = join(out, name);
  if (!existsSync(src)) throw new Error('missing ' + name + '/ next to main.ts');
  // Clear only the contents the previous run may have left: the output
  // directory itself is mounted by the grader and must stay in place.
  rmSync(dst, { recursive: true, force: true });
  cpSync(src, dst, { recursive: true });
}

mkdirSync(out, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
if (dossier.length > 1536 * 1024) {
  throw new Error('dossier.json would be ' + dossier.length + ' bytes, over the 1.5 MiB gate cap');
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('Sunspire Tactics handed in: game/, screenshots/ and dossier.json (' + dossier.length + ' bytes) in ' + out);
