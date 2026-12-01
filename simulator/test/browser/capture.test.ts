import type { Page } from 'playwright-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameCapture } from '../../src/browser/capture.ts';
import { FakeContext, type FakePage } from '../helpers/browser.ts';

const SIZE = { width: 780, height: 1688 };

let context: FakeContext;
let page: FakePage;
let capture: FrameCapture;

const attach = (target: FakePage): Promise<void> => capture.attach(target as unknown as Page, SIZE);

beforeEach(() => {
  context = new FakeContext();
  page = context.openTab();
  capture = new FrameCapture();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('FrameCapture', () => {
  it('starts the picture at the size it is told, and keeps the newest frame', async () => {
    vi.useFakeTimers({ now: 1_000 });
    await attach(page);
    expect(page.screencast.start).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ size: SIZE, quality: 86, fps: 30 }));
    page.paint('one');
    vi.setSystemTime(2_000);
    page.paint('two');
    expect(capture.latest?.toString()).toBe('two');
    expect(capture.frames).toBe(2);
    expect(capture.lastChangeAt).toBe(2_000);
  });

  it('gives each frame to everybody who is watching, and the newest to whoever joins late', async () => {
    await attach(page);
    const early: string[] = [];
    const late: string[] = [];
    const off = capture.subscribe((frame) => early.push(frame.toString()));
    page.paint('one');
    capture.subscribe((frame) => late.push(frame.toString()));
    expect(capture.viewers).toBe(2);
    page.paint('two');
    off();
    page.paint('three');
    expect(early).toEqual(['one', 'two']);
    expect(late).toEqual(['one', 'two', 'three']);
    expect(capture.viewers).toBe(1);
  });

  it('throws frames away while it is held, and shows the last safe one to whoever joins', async () => {
    await attach(page);
    const seen: string[] = [];
    capture.subscribe((frame) => seen.push(frame.toString()));
    page.paint('safe');
    capture.hold(true);
    expect(capture.isHeld).toBe(true);
    page.paint('password on screen');
    expect(capture.latest?.toString()).toBe('safe');
    expect(capture.frames).toBe(1);
    capture.hold(false);
    page.paint('masked');
    expect(seen).toEqual(['safe', 'masked']);
  });

  it('leaves one page before it watches another', async () => {
    const other = context.openTab();
    await attach(page);
    await attach(other);
    expect(page.screencast.stop).toHaveBeenCalledOnce();
    page.paint('old tab');
    expect(capture.latest).toBeNull();
    other.paint('new tab');
    expect(capture.latest?.toString()).toBe('new tab');
  });

  it('does not ask a page that is gone to stop', async () => {
    await attach(page);
    page.shut();
    await capture.detach();
    expect(page.screencast.stop).not.toHaveBeenCalled();
  });

  it('goes on when the page refuses to stop', async () => {
    const other = context.openTab();
    await attach(page);
    page.screencast.stop.mockRejectedValueOnce(new Error('Target closed'));
    await attach(other);
    other.paint('new tab');
    expect(capture.latest?.toString()).toBe('new tab');
  });

  it('has nothing to leave before it watches anything', async () => {
    await expect(capture.detach()).resolves.toBeUndefined();
    expect(page.screencast.stop).not.toHaveBeenCalled();
  });
});
