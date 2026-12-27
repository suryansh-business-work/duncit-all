import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { describeError, HttpError, isNetworkError, RETRIES, renderClient, TIMEOUTS, withRetry } from './net.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-net-'));
/** Each test sets how the stand-in server answers; `seen` is every request it got. */
let answer;
let seen = [];
let base;
const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    seen.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() });
    answer(req, res, seen.length);
  });
});
const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(() => {
  seen = [];
});
after(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const client = (over = {}) => renderClient({ base, token: 'tok', delayMs: 1, ...over });
const socketError = () => new TypeError('fetch failed', { cause: Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }) });

describe('errors', () => {
  it('calls a network failure and a struggling server retryable, and a refusal final', () => {
    assert.equal(isNetworkError(socketError()), true);
    assert.equal(isNetworkError(Object.assign(new Error('slow'), { name: 'TimeoutError' })), true);
    assert.equal(isNetworkError(Object.assign(new Error('stopped'), { name: 'AbortError' })), true);
    for (const status of [408, 429, 500, 503]) assert.equal(isNetworkError(new HttpError(status, 'x')), true, String(status));
    for (const status of [400, 404, 413]) assert.equal(isNetworkError(new HttpError(status, 'x')), false, String(status));
    assert.equal(isNetworkError(new TypeError('x is not a function')), false);
    assert.equal(isNetworkError(new Error('Chrome crashed')), false);
    assert.equal(isNetworkError(undefined), false);
  });

  it('says what really happened under "fetch failed"', () => {
    assert.equal(describeError(socketError()), 'fetch failed (ECONNRESET: socket hang up)');
    assert.equal(describeError(new Error('plain')), 'plain');
    assert.equal(describeError(new Error('empty cause', { cause: {} })), 'empty cause');
    assert.equal(describeError('words'), 'words');
  });
});

describe('withRetry', () => {
  it('tries a network failure four more times, waiting twice as long each time, then gives up with it', async () => {
    const tries = [];
    const started = Date.now();
    await assert.rejects(
      withRetry('job', async (done) => {
        tries.push(done);
        throw socketError();
      }, { delayMs: 10 }),
      /fetch failed/,
    );
    assert.deepEqual(tries, [0, 1, 2, 3, 4]);
    assert.equal(tries.length, RETRIES + 1);
    // 10 + 20 + 40 + 80
    assert.ok(Date.now() - started >= 140);
  });

  it('stops at once on a refusal', async () => {
    let tries = 0;
    await assert.rejects(
      withRetry('job', async () => {
        tries += 1;
        throw new HttpError(404, 'No export is waiting for this runner.');
      }),
      /No export is waiting/,
    );
    assert.equal(tries, 1);
  });
});

describe('renderClient.call', () => {
  it('sends the token and the body, and answers the JSON', async () => {
    answer = (req, res) => json(res, 200, { ok: true });
    assert.deepEqual(await client().call('POST', 'progress', { progress: 0.5 }), { ok: true });
    assert.equal(seen[0].url, '/progress');
    assert.equal(seen[0].headers.authorization, 'Bearer tok');
    assert.equal(seen[0].body, '{"progress":0.5}');
    await client().call('GET', 'job');
    assert.equal(seen[1].headers['content-type'], undefined);
  });

  it('retries a 502 and a dropped connection, and gets the answer', async () => {
    answer = (req, res, count) => {
      if (count === 1) return json(res, 502, {});
      if (count === 2) return req.socket.destroy();
      return json(res, 200, { export_id: 'e1' });
    };
    assert.deepEqual(await client().call('GET', 'job'), { export_id: 'e1' });
    assert.equal(seen.length, 3);
  });

  it('gives up on a server that never answers within the time limit', async () => {
    answer = () => undefined;
    await assert.rejects(client({ timeouts: { ...TIMEOUTS, call: 20 } }).call('GET', 'job'), { name: 'TimeoutError' });
    assert.equal(seen.length, RETRIES + 1);
  });

  it('keeps the server’s own words for a refusal, and names the step when there are none', async () => {
    answer = (req, res) => json(res, 400, { message: 'This export is not uploading a file.' });
    await assert.rejects(client().call('POST', 'complete'), { message: 'This export is not uploading a file.', status: 400 });
    answer = (req, res) => {
      res.writeHead(401);
      res.end('<html>');
    };
    await assert.rejects(client().call('GET', 'job'), { message: 'The server answered 401 to job.' });
  });
});

describe('renderClient.complete', () => {
  it('takes a 404 after a lost reply as already closed', async () => {
    answer = (req, res, count) => (count === 1 ? req.socket.destroy() : json(res, 404, {}));
    assert.deepEqual(await client().complete(), {});
  });

  it('fails on a 404 it gets first time, and on any other refusal', async () => {
    answer = (req, res) => json(res, 404, { message: 'No export is waiting for this runner.' });
    await assert.rejects(client().complete(), /No export is waiting/);
    answer = (req, res, count) => (count === 2 ? json(res, 500, {}) : json(res, 400, { message: 'Not uploading.' }));
    await assert.rejects(client().complete(), /Not uploading/);
  });
});

describe('renderClient.download', () => {
  const to = (contentType) => ({ file: `a.${contentType.split('/')[1]}`, path: path.join(dir, `a.${contentType.split('/')[1]}`) });
  const file = (res, body) => {
    res.writeHead(200, { 'content-type': 'video/mp4' });
    res.end(body);
  };

  it('writes the file, starting again after a transfer cut short', async () => {
    answer = (req, res, count) => {
      if (count > 1) return file(res, 'whole file');
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': '100' });
      res.write('half');
      return setTimeout(() => res.destroy(), 20);
    };
    assert.equal(await client().download(`${base}/a.mp4`, to, 'Clip'), 'a.mp4');
    assert.equal(fs.readFileSync(path.join(dir, 'a.mp4'), 'utf8'), 'whole file');
    assert.equal(seen.length, 2);
  });

  it('does not retry a file that is not there', async () => {
    answer = (req, res) => json(res, 404, {});
    await assert.rejects(client().download(`${base}/gone.mp4`, to, 'Clip'), { message: 'Could not download “Clip” (404).' });
    assert.equal(seen.length, 1);
  });
});

describe('renderClient.upload', () => {
  const rendered = path.join(dir, 'out.mp4');
  before(() => fs.writeFileSync(rendered, 'mp4!'));

  it('asks for a fresh ticket for every try and posts the file', async () => {
    let tickets = 0;
    let posts = 0;
    answer = (req, res) => {
      if (req.url === '/upload') {
        tickets += 1;
        return json(res, 200, { upload_url: `${base}/file`, ticket: `t ${tickets}` });
      }
      posts += 1;
      return posts === 1 ? json(res, 503, {}) : json(res, 200, { fileName: 'x' });
    };
    assert.equal(await client().upload(rendered, 'jam night.mp4'), 4);
    assert.deepEqual(
      seen.filter((request) => request.url.startsWith('/file')).map((request) => request.url),
      ['/file?ticket=t%201&fileName=jam%20night.mp4', '/file?ticket=t%202&fileName=jam%20night.mp4'],
    );
    assert.ok(seen.at(-1).body.includes('mp4!'));
  });

  it('stops on a file the server will not take', async () => {
    answer = (req, res) => (req.url === '/upload' ? json(res, 200, { upload_url: `${base}/file`, ticket: 't' }) : json(res, 413, {}));
    await assert.rejects(client().upload(rendered, 'jam.mp4'), { message: 'The upload answered 413.' });
    assert.equal(seen.length, 2);
  });
});
