import { EventEmitter } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import type http from 'node:http';
import path from 'node:path';
import type { Page } from 'playwright-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameCapture } from '../../src/browser/capture.ts';
import { sendFile, streamFrames } from '../../src/http/files.ts';
import { FakeContext, type FakePage } from '../helpers/browser.ts';
import { tempDir } from '../helpers/files.ts';
import { serve } from '../helpers/server.ts';

describe('sendFile', () => {
  const served = (file: string) => serve([{ method: 'GET', path: '/file', handler: ({ res }) => sendFile(res, file, 'video/mp4') }]);

  it('sends the whole file with its type and length', async () => {
    const file = path.join(await tempDir(), 'video.mp4');
    await writeFile(file, 'the video');
    const { call } = await served(file);
    const answer = await call('/file');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-type')).toBe('video/mp4');
    expect(answer.headers.get('content-length')).toBe('9');
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.text()).toBe('the video');
  });

  it('answers 404 for a file that is not there, without naming it', async () => {
    const { json } = await served(path.join(await tempDir(), 'missing.mp4'));
    expect(await json('/file')).toEqual({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'File not found' } } });
  });

  it('never sends a folder', async () => {
    const folder = path.join(await tempDir(), 'folder');
    await mkdir(folder);
    const { json } = await served(folder);
    expect((await json('/file')).status).toBe(404);
  });
});

/** A response that remembers what was written to it, and can be slow to send it. */
class FakeResponse extends EventEmitter {
  writableLength = 0;
  readonly writeHead = vi.fn();
  readonly sent: Buffer[] = [];

  write(chunk: Buffer): boolean {
    this.sent.push(chunk);
    return true;
  }

  /** The pictures, with their length prefixes checked and taken off. */
  get pictures(): string[] {
    return this.sent.map((chunk) => {
      expect(chunk.readUInt32BE(0)).toBe(chunk.length - 4);
      return chunk.subarray(4).toString();
    });
  }
}

describe('streamFrames', () => {
  let page: FakePage;
  let capture: FrameCapture;
  let response: FakeResponse;

  const watch = (fps: number): void => streamFrames(response as unknown as http.ServerResponse, capture, fps);

  beforeEach(async () => {
    vi.useFakeTimers();
    page = new FakeContext().openTab();
    capture = new FrameCapture();
    response = new FakeResponse();
    await capture.attach(page as unknown as Page, { width: 2, height: 2 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the picture that is already there at once, length first', () => {
    page.paint('first');
    watch(10);
    expect(response.writeHead).toHaveBeenCalledExactlyOnceWith(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
    expect(response.pictures).toEqual(['first']);
  });

  it('sends nothing until there is a picture', () => {
    watch(10);
    vi.advanceTimersByTime(1_000);
    expect(response.sent).toEqual([]);
  });

  it('sends at most as many pictures a second as it was asked for, always the newest', () => {
    watch(10);
    page.paint('one');
    page.paint('two');
    vi.advanceTimersByTime(99);
    expect(response.pictures).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(response.pictures).toEqual(['two']);
    vi.advanceTimersByTime(500);
    expect(response.pictures).toEqual(['two']);
  });

  it('lets a watcher that cannot keep up miss pictures, and never queues them', () => {
    watch(10);
    response.writableLength = 2 * 1024 * 1024 + 1;
    page.paint('missed');
    vi.advanceTimersByTime(100);
    page.paint('also missed');
    vi.advanceTimersByTime(100);
    expect(response.sent).toEqual([]);
    response.writableLength = 2 * 1024 * 1024;
    page.paint('newest');
    vi.advanceTimersByTime(100);
    expect(response.pictures).toEqual(['newest']);
  });

  it('stops when the watcher leaves', () => {
    watch(10);
    expect(capture.viewers).toBe(1);
    expect(vi.getTimerCount()).toBe(1);
    response.emit('close');
    expect(capture.viewers).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    page.paint('nobody');
    vi.advanceTimersByTime(1_000);
    expect(response.sent).toEqual([]);
  });
});
