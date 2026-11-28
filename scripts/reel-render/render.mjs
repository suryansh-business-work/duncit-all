// Renders one Reel Studio export on a GitHub Actions runner (.github/workflows/reel-render.yml).
//
// The server dispatched this run with one export id and a one-time token for it
// (server/src/modules/ai/reel/reel.export.cloud.ts). With that token, and nothing
// else, this script:
//   1. reads the reel (spec, assets, options)            GET  /reels/render/<id>/job
//   2. downloads every asset the edit uses into a temp public folder
//   3. bundles the studio's own composition (portals/marketing/.../composition/remotion)
//      and renders it to an H.264 MP4 with Remotion's server renderer, reporting progress
//   4. asks for an upload ticket and posts the file to the server's /upload route,
//      which keeps it on the VPS                         POST /reels/render/<id>/upload
//   5. tells the server the file is there (it measures it and marks the export READY)
// Any failure is reported back, so the export shows FAILED with the reason instead of
// waiting forever.
//
// Environment: EXPORT_ID, API_URL, RENDER_TOKEN, RUN_URL, RENDERER_DIR (where the
// Remotion packages were installed, pinned to the portal's versions).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const { EXPORT_ID, API_URL, RENDER_TOKEN, RUN_URL = '', RENDERER_DIR } = process.env;
const ENTRY = path.resolve('portals/marketing/src/pages/reels/composition/remotion/index.ts');
/** Progress is reported at most this often (0–1), so a long render does not flood the server. */
const PROGRESS_STEP = 0.05;

if (!EXPORT_ID || !API_URL || !RENDER_TOKEN || !RENDERER_DIR) {
  console.error('EXPORT_ID, API_URL, RENDER_TOKEN and RENDERER_DIR are required.');
  process.exit(1);
}

const base = `${API_URL.replace(/\/$/, '')}/reels/render/${encodeURIComponent(EXPORT_ID)}`;
const auth = { Authorization: `Bearer ${RENDER_TOKEN}` };

/** One call to the server's render routes; a refusal throws with the server's own words. */
async function call(method, step, body) {
  const res = await fetch(`${base}/${step}`, {
    method,
    headers: body ? { ...auth, 'Content-Type': 'application/json' } : auth,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `The server answered ${res.status} to ${step}.`);
  return json;
}

const EXTENSIONS = { 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/mp4': '.m4a' };

/** A file name for an asset's local copy: its id, then the type its server says it is. */
function localName(asset, contentType) {
  const type = (contentType || asset.mime_type || '').split(';')[0].trim();
  const fromUrl = path.extname(new URL(asset.url).pathname).toLowerCase();
  return `${asset.id.replace(/[^\w-]/g, '_')}${EXTENSIONS[type] || fromUrl || ''}`;
}

/** Download every asset the edit uses; answers asset id → file name in the public folder. */
async function downloadAssets(job, publicDir) {
  const used = new Set(job.used_asset_ids);
  const files = {};
  for (const asset of job.project.assets) {
    if (!used.has(asset.id) || !asset.url) continue;
    const res = await fetch(asset.url);
    if (!res.ok || !res.body) throw new Error(`Could not download “${asset.name}” (${res.status}).`);
    const name = localName(asset, res.headers.get('content-type'));
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(path.join(publicDir, name)));
    files[asset.id] = name;
    console.log(`downloaded ${asset.name} → ${name}`);
  }
  return files;
}

/**
 * Every bare import in the bundle resolves from RENDERER_DIR first, so the
 * composition, @remotion/media, the transitions and the bundler's own runtime
 * share ONE copy of remotion and react (two copies break Remotion's contexts).
 */
const sharedModules = (config) => ({
  ...config,
  resolve: { ...config.resolve, modules: [path.join(RENDERER_DIR, 'node_modules'), 'node_modules'] },
});

async function upload(file, name) {
  const { size } = fs.statSync(file);
  const target = await call('POST', 'upload', { size_bytes: size });
  const form = new FormData();
  form.append('file', await fs.openAsBlob(file, { type: 'video/mp4' }), name);
  const url = `${target.upload_url}?ticket=${encodeURIComponent(target.ticket)}&fileName=${encodeURIComponent(name)}`;
  const res = await fetch(url, { method: 'POST', body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `The upload answered ${res.status}.`);
  console.log(`uploaded ${size} bytes`);
}

async function main() {
  const job = await call('GET', 'job');
  await call('POST', 'progress', { progress: 0, run_url: RUN_URL });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-render-'));
  const publicDir = path.join(work, 'public');
  fs.mkdirSync(publicDir);
  const localFiles = await downloadAssets(job, publicDir);

  const require = createRequire(path.join(RENDERER_DIR, 'package.json'));
  const { bundle } = require('@remotion/bundler');
  const { ensureBrowser, renderMedia, selectComposition } = require('@remotion/renderer');

  const serveUrl = await bundle({ entryPoint: ENTRY, publicDir, webpackOverride: sharedModules });
  await ensureBrowser();
  const inputProps = { spec: job.project.spec, assets: job.project.assets, localFiles };
  const composition = await selectComposition({ serveUrl, id: 'reel', inputProps });
  await call('POST', 'progress', { progress: 0, duration_ms: (composition.durationInFrames / composition.fps) * 1000 });

  const output = path.join(work, job.file_name);
  let reported = 0;
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    outputLocation: output,
    inputProps,
    muted: job.muted,
    scale: job.scale,
    ...(job.license_key ? { licenseKey: job.license_key } : {}),
    onProgress: ({ progress }) => {
      if (progress - reported < PROGRESS_STEP) return;
      reported = progress;
      console.log(`rendered ${Math.round(progress * 100)}%`);
      call('POST', 'progress', { progress }).catch((error) => console.warn(`progress not reported: ${error.message}`));
    },
  });

  await upload(output, job.file_name);
  await call('POST', 'complete');
  console.log('export READY');
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  await call('POST', 'fail', { error: message.slice(0, 450) }).catch((reportError) => console.error(`could not report the failure: ${reportError.message}`));
  process.exit(1);
}
