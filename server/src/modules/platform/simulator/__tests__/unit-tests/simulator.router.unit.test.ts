import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { logs } from '@observability/log';
import { signedLink } from '@utils/signed-link';
import { internalMediaUrl } from '../../recordings/simulatorMedia';
import { buildSimulatorRouter } from '../../simulator.router';

const before = { dir: process.env.VPS_PRIVATE_DIR, jwt: process.env.JWT_SECRET };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simulator-router-'));
const BODY = '0123456789abcdef';
const NAME = 'recording.webm';
const BIG = 'big.mp4';

beforeAll(() => {
  process.env.VPS_PRIVATE_DIR = dir;
  process.env.JWT_SECRET = 'router-secret';
  fs.writeFileSync(path.join(dir, NAME), BODY);
  fs.writeFileSync(path.join(dir, '.hidden'), 'hidden');
  fs.writeFileSync(path.join(dir, BIG), Buffer.alloc(48 * 1024 * 1024));
});
afterAll(() => {
  for (const [name, value] of [['VPS_PRIVATE_DIR', before.dir], ['JWT_SECRET', before.jwt]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  fs.rmSync(dir, { recursive: true, force: true });
});
afterEach(() => jest.restoreAllMocks());

const app = express().use('/simulator', buildSimulatorRouter());
const linkTo = (name: string): string => new URL(internalMediaUrl(`vps-private:${name}`)).pathname;
const notFound = { status: 404, body: { error: 'Not found' } };

describe('a signed link', () => {
  it('opens the one file it names, privately', async () => {
    const res = await request(app).get(linkTo(NAME)).buffer(true);
    expect(res.status).toBe(200);
    expect(Buffer.from(res.body).toString()).toBe(BODY);
    expect(res.headers).toMatchObject({
      'cache-control': 'private, max-age=3600',
      'x-content-type-options': 'nosniff',
      'cross-origin-resource-policy': 'cross-origin',
      'accept-ranges': 'bytes',
    });
    expect(res.headers['content-disposition']).toBeUndefined();
  });

  it('serves a range, so a player can seek', async () => {
    const res = await request(app).get(linkTo(NAME)).set('Range', 'bytes=4-7').buffer(true);
    expect(res.status).toBe(206);
    expect(res.headers['content-range']).toBe(`bytes 4-7/${BODY.length}`);
    expect(Buffer.from(res.body).toString()).toBe('4567');
  });

  it('saves the file when asked to', async () => {
    const res = await request(app).get(`${linkTo(NAME)}?download=1`);
    // content-disposition 2 (express 5.3) leaves a plain filename unquoted; 1.x quoted it. Both are RFC 6266.
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="?recording\.webm"?$/);
  });
});

describe('a link that opens nothing', () => {
  const link = signedLink('simulator-media', 60_000);

  it.each([
    ['made up', () => 'nonsense'],
    ['forged', () => `${link.sign(`vps-private:${NAME}`).split('.')[0]}.${'A'.repeat(43)}`],
    ['for another route', () => signedLink('vps-private-media', 60_000).sign(`vps-private:${NAME}`)],
    ['expired', () => link.sign(`vps-private:${NAME}`, Date.now() - 120_000)],
    ['for a file that is gone', () => link.sign('vps-private:gone.webm')],
    ['for a file outside the store', () => link.sign('vps-private:../secrets.txt')],
    ['for something that is not a stored file', () => link.sign('https://example.com/x.webm')],
  ])('is %s', async (_what, token) => {
    const res = await request(app).get(`/simulator/media/${token()}`);
    expect(res).toMatchObject(notFound);
    expect(res.headers['cache-control']).toBeUndefined();
  });

  it('does not serve a hidden file even when it is signed', async () => {
    const debug = jest.spyOn(logs.server, 'debug').mockImplementation(() => undefined);
    const res = await request(app).get(linkTo('.hidden'));
    expect(res).toMatchObject(notFound);
    expect(res.text).not.toContain('hidden');
    expect(debug).toHaveBeenCalledWith('simulator', 'media', { error: expect.any(Error) });
  });
});

describe('a player that stops part-way', () => {
  it('is noted and nothing more is written to it', async () => {
    const noted = new Promise<unknown[]>((resolve) => {
      jest.spyOn(logs.server, 'debug').mockImplementation((...args: unknown[]) => resolve(args));
    });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const status = await new Promise<number | undefined>((resolve) => {
      const req = http.get({ port, path: linkTo(BIG) }, (res) => {
        res.once('data', () => {
          resolve(res.statusCode);
          req.destroy();
        });
        res.on('error', () => undefined);
      });
      req.on('error', () => undefined);
    });
    expect(status).toBe(200);
    expect(await noted).toEqual(['simulator', 'media', { error: expect.objectContaining({ code: expect.any(String) }) }]);
    await new Promise((resolve) => server.close(resolve));
  });
});
