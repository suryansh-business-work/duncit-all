/**
 * Draws the hero photo through the ripple shader. Loaded only when WebGL works
 * and motion is welcome; stops drawing while the hero is off-screen or the tab
 * is hidden. Resolves once the photo is on the GPU, so the page swaps the
 * plain <img> for the canvas only when there is something to show.
 */
import * as THREE from 'three';
import { FRAGMENT, VERTEX, coverScale } from './shader';

export interface RippleOptions {
  canvas: HTMLCanvasElement;
  /** The photo to draw: the same URL the plain <img> shows. */
  src: string;
  pixelRatio: number;
  win: Window;
}

/** Frame-rate independent easing: `rate` is the share closed per second. */
export const damp = (current: number, target: number, rate: number, seconds: number): number =>
  current + (target - current) * (1 - Math.exp(-rate * seconds));

export async function startRipple({ canvas, src, pixelRatio, win }: RippleOptions): Promise<() => void> {
  const texture = await new THREE.TextureLoader().loadAsync(src);
  texture.colorSpace = THREE.SRGBColorSpace;
  const image = texture.image as { width: number; height: number };
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setPixelRatio(pixelRatio);
  const uniforms = {
    uTexture: { value: texture },
    uCover: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uHover: { value: 0 },
    uTime: { value: 0 },
    uWave: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geometry, material));
  const camera = new THREE.Camera();
  const pointer = { x: 0.5, y: 0.5, over: false };
  let lastScroll = win.scrollY;
  let wave = 0;
  let raf = 0;
  let last = 0;
  let onScreen = true;

  const resize = () => {
    const width = canvas.clientWidth;
    const height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    uniforms.uCover.value.set(...coverScale(image.width / image.height, width / height));
  };

  const frame = (now: number) => {
    const seconds = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    // Scroll speed in viewports per second sets how hard the photo sways.
    const moved = Math.abs(win.scrollY - lastScroll) / Math.max(win.innerHeight, 1);
    lastScroll = win.scrollY;
    wave = damp(wave, Math.min(seconds > 0 ? moved / seconds : 0, 1), 4, seconds);
    uniforms.uWave.value = wave;
    uniforms.uHover.value = damp(uniforms.uHover.value, pointer.over ? 1 : 0, 5, seconds);
    uniforms.uMouse.value.set(damp(uniforms.uMouse.value.x, pointer.x, 8, seconds), damp(uniforms.uMouse.value.y, pointer.y, 8, seconds));
    uniforms.uTime.value = now / 1000;
    renderer.render(scene, camera);
    raf = win.requestAnimationFrame(frame);
  };

  const run = () => {
    if (raf || !onScreen || win.document.hidden) return;
    last = 0;
    raf = win.requestAnimationFrame(frame);
  };
  const halt = () => {
    win.cancelAnimationFrame(raf);
    raf = 0;
  };

  const onMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / Math.max(rect.width, 1);
    pointer.y = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1);
    pointer.over = true;
  };
  const onLeave = () => {
    pointer.over = false;
  };
  const onVisibility = () => (win.document.hidden ? halt() : run());
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) run();
    else halt();
  });

  observer.observe(canvas);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  win.addEventListener('resize', resize);
  win.document.addEventListener('visibilitychange', onVisibility);
  resize();
  run();

  return () => {
    halt();
    observer.disconnect();
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerleave', onLeave);
    win.removeEventListener('resize', resize);
    win.document.removeEventListener('visibilitychange', onVisibility);
    geometry.dispose();
    material.dispose();
    texture.dispose();
    renderer.dispose();
  };
}
