// ASHENVALE — a survival game for make.fun's
// "Make the best survival game" bounty (program/v1).
//
// The game is plain static files under game/ (index.html + ES modules, no
// library, no network request). This program hands it in: it copies game/
// and screenshots/ from beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library, exactly as the
// grader expects.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each,
 * where buildDossier itself stops at the first: a cap (`dossier cap:`) with the
 * path over it and what was measured, or another rule a file breaks
 * (`dossier:`). Reads only directory listings and each screenshot's first 8
 * bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? Infinity;
  let entries = 0;
  let treeBytes = 0;
  const walk = (path: string, shown: string): void => {
    for (const entry of listing(path, shown)) {
      const child = join(path, entry.name);
      const shownChild = `${shown}/${entry.name}`;
      entries += 1;
      if (entries > maxEntries) found.push(`dossier cap: ${shown} has more than ${n(maxEntries)} entries`);
      if (Buffer.byteLength(shownChild, 'utf8') > maxPathBytes) {
        found.push(`dossier cap: ${shownChild} path is over ${n(maxPathBytes)} bytes`);
      }
      if (entry.isDirectory()) {
        walk(child, shownChild);
        continue;
      }
      const size = lstatSync(child).size;
      treeBytes += size;
      if (treeBytes > maxTreeBytes) found.push(`dossier cap: ${shown} is over ${n(maxTreeBytes)} bytes`);
    }
  };
  walk(treeDir, root);

  // Screenshots: at most `max` files, each under `max_bytes`, each a real
  // PNG or JPEG by its magic bytes.
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = listing(shotsDir, 'screenshots').filter((e) => !e.isDirectory());
    if (shots.length > caps.screenshots.max) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files, over ${caps.screenshots.max}`);
    }
    for (const shot of shots) {
      const file = join(shotsDir, shot.name);
      const size = lstatSync(file).size;
      if (size > caps.screenshots.max_bytes) {
        found.push(`dossier cap: screenshots/${shot.name} is ${n(size)} bytes, over ${n(caps.screenshots.max_bytes)}`);
      }
      const fd = openSync(file, 'r');
      const head = Buffer.alloc(8);
      readSync(fd, head, 0, 8, 0);
      closeSync(fd);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) found.push(`dossier: screenshots/${shot.name} is not a PNG or JPEG`);
    }
  }
  return found;
}

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: DossierError): string {
  const lines = [`dossier refused: ${err.message}`];
  for (const line of dossierRefusals(dir, root, caps)) lines.push(line);
  // The caps the dossier builder itself enforces on its own output.
  if (err.message.includes('text_max_bytes')) {
    lines.push(`dossier cap: dossier text is over ${caps.text_max_bytes.toLocaleString('en-US')} bytes`);
  }
  return lines.join('\n');
}
