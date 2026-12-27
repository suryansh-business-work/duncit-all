// render.mjs end to end, as the workflow runs it: against a stand-in server, with
// stand-in Remotion packages where RENDERER_DIR would hold the real ones.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./render.mjs', import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-render-test-'));
let base;
let seen = [];
/** Steps the stand-in server refuses, as `step → status`. */
let refused = {};
/** What one test changes in the job the server hands out. */
let jobOver = {};

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const step = req.url.split('?')[0].split('/').at(-1);
    seen.push({ step, body: Buffer.concat(chunks).toString() });
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, { 'content-type': type });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
    if (refused[step]) return send(refused[step], { message: `refused ${step}` });
    if (step === 'job') {
      return send(200, {
        file_name: 'jam.mp4',
        muted: false,
        scale: 1,
        license_key: 'key-1',
        used_asset_ids: ['a 1', 'a2'],
        project: {
          spec: {},
          assets: [
            { id: 'a 1', name: 'Clip', url: `${base}/files/clip.mov`, mime_type: 'video/quicktime' },
            { id: 'a2', name: 'Logo', url: `${base}/files/logo.PNG`, mime_type: '' },
            { id: 'unused', name: 'Other', url: `${base}/files/other.mp4` },
          ],
        },
        ...jobOver,
      });
    }
    if (step === 'clip.mov') return send(200, 'clip', 'video/quicktime; charset=binary');
    if (step === 'logo.PNG') return send(200, 'logo', 'application/x-unknown');
    // No type from the server, none on the asset, no extension in the address.
    if (step === 'raw') return res.writeHead(200).end('raw');
    if (step === 'upload' && req.url.includes('ticket=')) return send(200, { fileName: 'stored' });
    if (step === 'upload') return send(200, { upload_url: `${base}/upload`, ticket: 't1' });
    return send(200, { ok: true });
  });
});

const stub = (name, source) => {
  const folder = path.join(dir, 'node_modules', ...name.split('/'));
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ name, main: 'index.js' }));
  fs.writeFileSync(path.join(folder, 'index.js'), source);
};

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  stub('@remotion/bundler', `exports.bundle = async ({ webpackOverride }) => webpackOverride({ resolve: {} }).resolve.modules[0];`);
  stub(
    '@remotion/renderer',
    `const fs = require('node:fs');
     exports.ensureBrowser = async () => {};
     exports.selectComposition = async ({ inputProps }) => ({ durationInFrames: 60, fps: 30, inputProps });
     exports.renderMedia = async ({ outputLocation, inputProps, licenseKey, onProgress }) => {
       if (process.env.STUB_RENDER_FAILS) throw new Error('Chrome crashed');
       onProgress({ progress: 0.01 });
       onProgress({ progress: 0.5 });
       fs.writeFileSync(outputLocation, JSON.stringify({ files: inputProps.localFiles, licenseKey }));
     };`,
  );
});
beforeEach(() => {
  seen = [];
  refused = {};
  jobOver = {};
});
after(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function run(env = {}) {
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, EXPORT_ID: 'e1', API_URL: `${base}/`, RENDER_TOKEN: 'tok', RUN_URL: 'https://github.com/run/1', RENDERER_DIR: dir, RENDER_BACKOFF_MS: '1', ...env },
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  return new Promise((resolve) => child.on('close', (code) => resolve({ code, output })));
}

const bodies = (step) => seen.filter((request) => request.step === step).map((request) => request.body);

describe('render.mjs', () => {
  it('reads the job, fetches only the footage used, renders, uploads and completes', async () => {
    const { code, output } = await run();
    assert.equal(code, 0, output);
    assert.match(output, /downloaded Clip → a_1\.mov/);
    assert.match(output, /downloaded Logo → a2\.png/);
    assert.match(output, /rendered 50%/);
    assert.match(output, /export READY/);
    assert.equal(seen.some((request) => request.step === 'other.mp4'), false);
    assert.match(bodies('progress')[0], /"run_url":"https:\/\/github\.com\/run\/1"/);
    assert.ok(bodies('progress').some((body) => body === '{"progress":0,"duration_ms":2000}'));
    assert.ok(bodies('upload').at(-1).includes('"licenseKey":"key-1"'));
    assert.equal(bodies('complete').length, 1);
    assert.equal(bodies('fail').length, 0);
  });

  it('reports a render that broke, as not the network’s fault', async () => {
    const { code, output } = await run({ STUB_RENDER_FAILS: '1' });
    assert.equal(code, 1, output);
    assert.deepEqual(bodies('fail'), ['{"error":"Chrome crashed","network":false}']);
  });

  it('flags a failure the network caused, after retrying it', async () => {
    refused = { job: 503 };
    const { code, output } = await run();
    assert.equal(code, 1, output);
    assert.equal(bodies('job').length, 5);
    assert.deepEqual(bodies('fail'), ['{"error":"refused job","network":true}']);
  });

  it('keeps rendering when progress cannot be reported, and says when the failure report is lost too', async () => {
    refused = { complete: 400, fail: 400 };
    const { code, output } = await run();
    assert.equal(code, 1);
    assert.match(output, /could not report the failure: refused fail/);
    refused = {};
  });

  it('says so when a progress report is refused mid-render', async () => {
    let calls = 0;
    Object.defineProperty(refused, 'progress', { configurable: true, get: () => ((calls += 1) > 2 ? 400 : 0) });
    const { code, output } = await run();
    assert.equal(code, 0, output);
    assert.match(output, /progress not reported: refused progress/);
  });

  it('names a file of unknown type by its id alone, and renders with no licence on the default backoff', async () => {
    jobOver = { license_key: '', used_asset_ids: ['r1'], project: { spec: {}, assets: [{ id: 'r1', name: 'Raw', url: `${base}/files/raw` }] } };
    const { code, output } = await run({ RENDER_BACKOFF_MS: '' });
    assert.equal(code, 0, output);
    assert.match(output, /downloaded Raw → r1\n/);
    assert.equal(bodies('upload').at(-1).includes('licenseKey'), false);
  });

  it('refuses to start without its inputs', async () => {
    const { code, output } = await run({ RENDER_TOKEN: '' });
    assert.equal(code, 1);
    assert.match(output, /are required/);
    assert.equal(seen.length, 0);
  });
});
