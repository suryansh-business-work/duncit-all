/**
 * The progress bar: a native range input (so it is keyboard- and
 * screen-reader-operable as it is), the loaded part drawn behind it, and the
 * time under the pointer shown while hovering.
 */
import { bufferedFraction, clampTime, formatTutorialDuration } from '@duncit/utils';
import { el } from '../survey/dom';

export const SEEK_STEPS = 1000;

export interface SeekBar {
  element: HTMLElement;
  update: () => void;
}

const rangesOf = (video: HTMLVideoElement) =>
  Array.from({ length: video.buffered.length }, (_, index) => ({ start: video.buffered.start(index), end: video.buffered.end(index) }));

export function createSeekBar(video: HTMLVideoElement, label: string): SeekBar {
  const loaded = el('div', { class: 'pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/40', attrs: { 'aria-hidden': 'true' } });
  const hover = el('span', {
    class: 'pointer-events-none absolute -top-8 -translate-x-1/2 rounded-md bg-frame px-2 py-0.5 font-head text-xs font-bold text-white',
    attrs: { hidden: true, 'aria-hidden': 'true' },
  });
  const input = el('input', {
    class: 'relative h-1.5 w-full cursor-pointer appearance-auto bg-transparent accent-primary',
    attrs: { type: 'range', min: 0, max: SEEK_STEPS, step: 1, value: 0, 'aria-label': label },
  });
  const track = el('div', { class: 'absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/20', attrs: { 'aria-hidden': 'true' } }, [loaded]);
  const element = el('div', { class: 'relative flex h-6 items-center' }, [track, input, hover]);

  input.addEventListener('input', () => {
    video.currentTime = clampTime((Number(input.value) / SEEK_STEPS) * video.duration, video.duration);
  });
  input.addEventListener('pointermove', (event) => {
    const box = input.getBoundingClientRect();
    if (!Number.isFinite(video.duration) || box.width <= 0) return;
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    hover.textContent = formatTutorialDuration(fraction * video.duration);
    hover.style.left = `${fraction * 100}%`;
    hover.hidden = false;
  });
  input.addEventListener('pointerleave', () => {
    hover.hidden = true;
  });

  const update = () => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    input.value = String(duration > 0 ? Math.round((video.currentTime / duration) * SEEK_STEPS) : 0);
    input.setAttribute('aria-valuetext', `${formatTutorialDuration(video.currentTime)} / ${formatTutorialDuration(duration)}`);
    loaded.style.width = `${bufferedFraction(rangesOf(video), duration, video.currentTime) * 100}%`;
  };
  return { element, update };
}
