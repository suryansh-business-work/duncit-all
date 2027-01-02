import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { byteRange, sendStatic } from '../files';

const dir = mkdtempSync(join(tmpdir(), 'store-files-'));
const film = join(dir, 'film.mp4');
writeFileSync(film, '0123456789');
const picture = join(dir, 'picture.webp');
writeFileSync(picture, 'webp');

function send(file: string, headers: Record<string, string> = {}) {
  const res = { writeHead: vi.fn(), end: vi.fn() };
  sendStatic({ method: 'GET', headers } as unknown as IncomingMessage, res as unknown as ServerResponse, file, `/store-art/${file}`);
  const [status, sent] = res.writeHead.mock.calls[0] as [number, Record<string, string>];
  return { status, headers: sent, body: String(res.end.mock.calls[0]?.[0]) };
}

describe('byteRange', () => {
  it.each([
    [undefined, null],
    ['bytes=-', null],
    ['items=0-1', null],
    ['bytes=0-1', { from: 0, to: 1 }],
    ['bytes=4-', { from: 4, to: 9 }],
    ['bytes=8-99', { from: 8, to: 9 }],
    ['bytes=-3', { from: 7, to: 9 }],
    ['bytes=-30', { from: 0, to: 9 }],
    ['bytes=12-', null],
  ])('%s of ten bytes', (header, wanted) => {
    expect(byteRange(header, 10)).toEqual(wanted);
  });
});

describe('serving a film', () => {
  it('sends the piece a player asks for, as iOS needs', () => {
    const { status, headers, body } = send(film, { range: 'bytes=2-4' });
    expect([status, headers['Content-Range'], headers['Content-Type'], body]).toEqual([206, 'bytes 2-4/10', 'video/mp4', '234']);
  });

  it('sends it whole, saying pieces may be asked for, without a range', () => {
    const { status, headers, body } = send(film);
    expect([status, headers['Accept-Ranges'], body]).toEqual([200, 'bytes', '0123456789']);
  });

  it('leaves a picture as it was', () => {
    const { status, headers } = send(picture, { range: 'bytes=0-1' });
    expect([status, headers['Accept-Ranges']]).toEqual([200, undefined]);
  });
});

describe('how long a file is kept', () => {
  it.each([
    ['/assets/app.js', 'public, max-age=31536000, immutable'],
    ['/store-art/hero.webp', 'public, max-age=86400, stale-while-revalidate=604800'],
    ['/icons/icon-180.png', 'public, max-age=3600'],
  ])('%s', (path, cache) => {
    const res = { writeHead: vi.fn(), end: vi.fn() };
    sendStatic({ method: 'GET', headers: {} } as unknown as IncomingMessage, res as unknown as ServerResponse, picture, path);
    expect(res.writeHead.mock.calls[0][1]['Cache-Control']).toBe(cache);
  });
});
