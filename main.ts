// Meridian Token Launch Radar — Entrypoint (Node 22, standard library only)
// Reads sealed /input/snapshot.json, fits & cross-validates the empirical Huber-Bayes valuation
// and Bayesian launch-survival models from the snapshot's own peers, writes /output/board.json,
// /output/data.js, /output/dashboard/, /output/screenshots/, and canonical /output/dossier.json.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

const TEXT_MAX_BYTES = 65_536;
const DOSSIER_GATE_MAX_BYTES = 1_572_864; // 1.5 MiB scorer cap
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function readArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

/** Read PNG IHDR or JPEG SOF pixel dimensions to enforce gate rule (short >= 800, long <= 1440). */
function imageDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  // PNG: 8-byte magic + 4-byte length + 'IHDR' + 4-byte width + 4-byte height
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16, false), height: view.getUint32(20, false) };
  }
  // JPEG: scan markers for SOF0..SOF3 / SOF5..SOF15
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) {
        at++;
        continue;
      }
      const marker = bytes[at + 1]!;
      if (marker === 0xff) {
        at++;
        continue;
      }
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        at += 2;
        continue;
      }
      const segLen = (bytes[at + 2]! << 8) | bytes[at + 3]!;
      if (segLen < 2 || at + 2 + segLen > bytes.length) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        const height = (bytes[at + 5]! << 8) | bytes[at + 6]!;
        const width = (bytes[at + 7]! << 8) | bytes[at + 8]!;
        return { width, height };
      }
      at += 2 + segLen;
    }
  }
  return null;
}

function copyFlatDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from)
    .filter((n) => !n.startsWith('.'))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const copied: string[] = [];
  for (const name of names) {
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    if (!PLAIN_NAME.test(name)) {
      throw new Error(`Invalid file name ${name} in ${from}`);
    }
    copyFileSync(src, join(to, name));
    copied.push(name);
  }
  return copied;
}

const inputArg = readArg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`meridian-radar: missing snapshot at ${inputFile}\n`);
  process.exit(2);
}
const outDir = readArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`meridian-radar: board failed gate check: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

const dashFiles = copyFlatDir(join(here, 'dashboard'), join(outDir, 'dashboard'));
for (const df of dashFiles) {
  const txt = readFileSync(join(outDir, 'dashboard', df), 'utf8');
  if (/https?:\/\//i.test(txt)) {
    process.stderr.write(`meridian-radar: network URL detected in dashboard/${df}\n`);
    process.exit(1);
  }
}

const shots = copyFlatDir(join(here, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < 3 || shots.length > 4) {
  process.stderr.write(`meridian-radar: expected 3..4 screenshots in screenshots/, found ${shots.length}\n`);
  process.exit(1);
}
for (const shot of shots) {
  const raw = readFileSync(join(outDir, 'screenshots', shot));
  const dims = imageDimensions(raw);
  if (dims === null) {
    process.stderr.write(`meridian-radar: unreadable image header in screenshots/${shot}\n`);
    process.exit(1);
  }
  const longSide = Math.max(dims.width, dims.height);
  const shortSide = Math.min(dims.width, dims.height);
  if (longSide > 1440 || shortSide < 800) {
    process.stderr.write(
      `meridian-radar: screenshots/${shot} dimensions ${dims.width}x${dims.height} violate gate (short >= 800, long <= 1440)\n`,
    );
    process.exit(1);
  }
}

const dossierBytes = buildDossier(outDir, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: DASHBOARD_CAPS,
});
if (dossierBytes.byteLength > DOSSIER_GATE_MAX_BYTES) {
  process.stderr.write(
    `meridian-radar: dossier.json is ${dossierBytes.byteLength} bytes, exceeding 1.5 MiB gate cap (${DOSSIER_GATE_MAX_BYTES})\n`,
  );
  process.exit(1);
}
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);

process.stdout.write(
  `meridian-radar: ${radar.counts.total_protocols} protocols -> ${radar.counts.ranked_pre_token} ranked (${radar.counts.watchlist} watchlist, ${radar.counts.early_below_floor} early, ${radar.counts.unlisted_sub_protocols} sub-modules), ${radar.counts.set_aside_wrappers} set-aside, ${radar.counts.live_tokens} live\n` +
    `meridian-radar: LOO blind error x${radar.validation.model_loo_mae_x} (med x${radar.validation.model_loo_med_x}) vs starter x${radar.validation.starter_loo_mae_x}; walk-forward x${radar.validation.model_wf_mae_x} vs starter x${radar.validation.starter_wf_mae_x}\n` +
    `meridian-radar: wrote board.json, data.js, dashboard/ (${dashFiles.length} files), screenshots/ (${shots.length} images), dossier.json (${dossierBytes.byteLength} bytes)\n`,
);
