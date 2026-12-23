// @vitest-environment jsdom
import { logs } from '@duncit/logs';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootHeroRipple } from '../boot';
import type { RippleOptions } from '../ripple';

const page = () => {
  document.body.innerHTML = `
    <div data-hero-ripple>
      <img src="/home/hero-workshop.jpg" alt="Friends at a workshop" />
      <canvas></canvas>
    </div>`;
  return document.querySelector<HTMLElement>('[data-hero-ripple]') as HTMLElement;
};
const webgl = (on: boolean) => vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((on ? {} : null) as RenderingContext);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  Reflect.deleteProperty(navigator, 'connection');
});

describe('bootHeroRipple', () => {
  it('does nothing on a page without the hero photo', () => {
    const load = vi.fn();
    bootHeroRipple(window, load)();
    expect(load).not.toHaveBeenCalled();
  });

  it('keeps the plain photo for reduced motion, without loading three.js', () => {
    const frame = page();
    webgl(true);
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    const load = vi.fn();
    bootHeroRipple(window, load);
    expect(load).not.toHaveBeenCalled();
    expect(frame.dataset.gl).toBeUndefined();
  });

  it('keeps the plain photo when WebGL is missing', () => {
    page();
    webgl(false);
    const load = vi.fn();
    bootHeroRipple(window, load);
    expect(load).not.toHaveBeenCalled();
  });

  it('fades the ripple in over the photo once it is drawn, and stops it on teardown', async () => {
    const frame = page();
    webgl(true);
    const stopRipple = vi.fn();
    let options: RippleOptions | undefined;
    const startRipple = vi.fn(async (given: RippleOptions) => {
      options = given;
      return stopRipple;
    });
    const stop = bootHeroRipple(window, () => Promise.resolve({ startRipple }));
    await settle();
    expect(frame.dataset.gl).toBe('live');
    expect(options?.src).toContain('/home/hero-workshop.jpg');
    expect(options?.pixelRatio).toBe(2);
    stop();
    expect(stopRipple).toHaveBeenCalled();
  });

  it('draws at a lower sharpness when data saver is on', async () => {
    page();
    webgl(true);
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    let options: RippleOptions | undefined;
    bootHeroRipple(window, () =>
      Promise.resolve({
        startRipple: async (given: RippleOptions) => {
          options = given;
          return () => undefined;
        },
      }),
    );
    await settle();
    expect(options?.pixelRatio).toBe(1.5);
  });

  it('keeps the plain photo and logs when the effect cannot start', async () => {
    const frame = page();
    webgl(true);
    const error = vi.spyOn(logs.website.duncit, 'error').mockImplementation(() => undefined);
    const failure = new Error('texture failed');
    bootHeroRipple(window, () => Promise.resolve({ startRipple: () => Promise.reject(failure) }));
    await settle();
    expect(frame.dataset.gl).toBeUndefined();
    expect(error).toHaveBeenCalledWith('home', 'hero-ripple', { error: failure });
  });

  it('uses the real ripple module by default and keeps the photo when its texture cannot load', async () => {
    const frame = page();
    webgl(true);
    const missing = new Error('photo unreachable');
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockRejectedValue(missing);
    const error = vi.spyOn(logs.website.duncit, 'error').mockImplementation(() => undefined);
    bootHeroRipple(window);
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith('home', 'hero-ripple', { error: missing }), { timeout: 4000 });
    expect(frame.dataset.gl).toBeUndefined();
  });

  it('stops a ripple that finished starting after the page was torn down', async () => {
    const frame = page();
    webgl(true);
    const stopRipple = vi.fn();
    const stop = bootHeroRipple(window, () => Promise.resolve({ startRipple: async () => stopRipple }));
    stop();
    await settle();
    expect(stopRipple).toHaveBeenCalled();
    expect(frame.dataset.gl).toBeUndefined();
  });
});
