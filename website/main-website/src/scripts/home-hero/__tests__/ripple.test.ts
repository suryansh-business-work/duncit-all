// @vitest-environment jsdom
import type * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// jsdom has no GPU and loads no images: the renderer and the texture loader are
// swapped out; the material, scene and uniforms are the real three.js.
const renderer = { setPixelRatio: vi.fn(), setSize: vi.fn(), render: vi.fn(), dispose: vi.fn() };
const texture = { image: { width: 1408, height: 768 }, colorSpace: '', dispose: vi.fn() };
let rendered: { uniforms: Record<string, { value: unknown }> } | undefined;
vi.mock('three', async (importOriginal) => {
  const real = await importOriginal<typeof THREE>();
  class FakeLoader {
    loadAsync() {
      return Promise.resolve(texture);
    }
  }
  return { ...real, WebGLRenderer: vi.fn(() => renderer), TextureLoader: FakeLoader };
});

const { damp, startRipple } = await import('../ripple');

let frames: FrameRequestCallback[] = [];
let observed: IntersectionObserverCallback;
const flush = (now: number) => {
  const pending = frames;
  frames = [];
  pending.forEach((callback) => callback(now));
};
const uniform = (name: string) => rendered?.uniforms[name].value;

const running: (() => void)[] = [];

beforeEach(() => {
  frames = [];
  rendered = undefined;
  renderer.render.mockImplementation((scene: THREE.Scene) => {
    rendered = (scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material;
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        observed = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frames = [];
  });
  Object.defineProperty(window, 'innerHeight', { value: 1000, configurable: true });
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true });
});

afterEach(() => {
  // A test that failed early must not leave its listeners for the next one.
  running.splice(0).forEach((stop) => stop());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.values(renderer).forEach((fn) => fn.mockClear());
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
});

const mount = async () => {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: 600, configurable: true });
  Object.defineProperty(canvas, 'clientHeight', { value: 600, configurable: true });
  canvas.getBoundingClientRect = () => ({ left: 100, top: 100, width: 600, height: 600 }) as DOMRect;
  const stop = await startRipple({ canvas, src: '/home/hero-workshop.jpg', pixelRatio: 1.5, win: window });
  running.push(stop);
  return { canvas, stop };
};
const visible = (on: boolean) => observed([{ isIntersecting: on } as IntersectionObserverEntry], {} as IntersectionObserver);

describe('damp', () => {
  it('eases towards the target, frame-rate independent', () => {
    expect(damp(0, 10, 5, 0)).toBe(0);
    expect(damp(0, 10, 5, 100)).toBeCloseTo(10);
    const step = damp(0, 10, 5, 0.1);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(10);
  });
});

describe('startRipple', () => {
  it('draws the photo covering the circle, in sRGB, at the chosen sharpness', async () => {
    const { stop } = await mount();
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(1.5);
    expect(texture.colorSpace).toBe('srgb');
    flush(1000);
    const cover = uniform('uCover') as THREE.Vector2;
    expect(cover.x).toBeCloseTo(768 / 1408);
    expect(cover.y).toBe(1);
    stop();
  });

  it('ripples from where the pointer is and calms down when it leaves', async () => {
    const { canvas, stop } = await mount();
    flush(1000);
    canvas.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 700, clientY: 100 }));
    for (let t = 1100; t < 3000; t += 100) flush(t);
    expect(uniform('uHover')).toBeCloseTo(1, 2);
    const mouse = uniform('uMouse') as THREE.Vector2;
    expect(mouse.x).toBeCloseTo(1, 2);
    expect(mouse.y).toBeCloseTo(1, 2);
    canvas.dispatchEvent(new Event('pointerleave'));
    for (let t = 3000; t < 6000; t += 100) flush(t);
    expect(uniform('uHover')).toBeCloseTo(0, 2);
    stop();
  });

  it('sways while the page scrolls fast and settles when it stops', async () => {
    const { stop } = await mount();
    flush(1000);
    window.scrollY = 600;
    flush(1100);
    expect(uniform('uWave')).toBeGreaterThan(0.2);
    for (let t = 1200; t < 4000; t += 100) flush(t);
    expect(uniform('uWave')).toBeCloseTo(0, 2);
    stop();
  });

  it('stops drawing off screen or in a hidden tab, and resumes when back', async () => {
    const { stop } = await mount();
    visible(false);
    expect(frames).toHaveLength(0);
    visible(true);
    visible(true);
    expect(frames).toHaveLength(1);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames).toHaveLength(0);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames).toHaveLength(1);
    stop();
  });

  it('refits the photo when the window resizes', async () => {
    const { canvas, stop } = await mount();
    Object.defineProperty(canvas, 'clientWidth', { value: 1200, configurable: true });
    window.dispatchEvent(new Event('resize'));
    expect(renderer.setSize).toHaveBeenLastCalledWith(1200, 600, false);
    stop();
  });

  it('lets go of the GPU and every listener when stopped', async () => {
    const { canvas, stop } = await mount();
    stop();
    expect(renderer.dispose).toHaveBeenCalled();
    expect(texture.dispose).toHaveBeenCalled();
    expect(frames).toHaveLength(0);
    canvas.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 1, clientY: 1 }));
    window.dispatchEvent(new Event('resize'));
    expect(renderer.setSize).toHaveBeenCalledTimes(1);
  });
});
