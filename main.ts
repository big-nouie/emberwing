// EmberWing hand-in program (Node 22, standard library only).
//
// The playable game is the static folder game/ (WebGL2, ES modules, no build step, no network).
// This program copies game/ and screenshots/ into the output directory and writes dossier.json
// with the kit's unchanged vendor/makefun-game.ts, exactly as the bounty's gate rebuilds it.
//
//   Grader:  node /bot/main.ts            -> writes /output
//   Locally: MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Determinism: the copy walks directories in sorted order and the dossier library itself writes
// canonical JSON, so two runs over the same commit produce byte-identical output.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** The scorer's caps (its gate.json): only text_max_bytes shapes bytes, the rest refuse early. */
const GATE_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Copy a directory tree in sorted order, leaving every file 0644 and folder 0755 for the collector. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  const names = readdirSync(from).sort();
  for (const name of names) {
    const source = join(from, name);
    const target = join(to, name);
    const info = statSync(source);
    if (info.isDirectory()) {
      copyTree(source, target);
    } else if (info.isFile()) {
      copyFileSync(source, target);
      chmodSync(target, 0o644);
    }
  }
}

mkdirSync(outputDir, { recursive: true });
copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
const shotsDir = join(repoRoot, 'screenshots');
if (existsSync(shotsDir)) copyTree(shotsDir, join(outputDir, 'screenshots'));
else mkdirSync(join(outputDir, 'screenshots'), { recursive: true });

const dossierPath = join(outputDir, 'dossier.json');
writeFileSync(dossierPath, buildDossier(outputDir, GATE_CAPS));
chmodSync(dossierPath, 0o644);
