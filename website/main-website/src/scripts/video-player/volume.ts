/** Mute button and volume slider. */
import { el } from '../survey/dom';
import { controlButton, relabel, type PlayerCopy } from './dom';

export const VOLUME_STEP = 0.1;

export interface Volume {
  element: HTMLElement;
  update: () => void;
  /** Up or down by `delta` (0..1), unmuting on the way up. */
  nudge: (delta: number) => void;
  toggleMute: () => void;
}

export function createVolume(video: HTMLVideoElement, copy: PlayerCopy): Volume {
  const button = controlButton(copy.mute, 'fa-volume-high');
  const slider = el('input', {
    class: 'hidden h-1.5 w-20 cursor-pointer accent-primary sm:block',
    attrs: { type: 'range', min: 0, max: 100, step: 5, value: 100, 'aria-label': copy.volume },
  });
  const toggleMute = () => {
    video.muted = !video.muted;
  };
  button.addEventListener('click', toggleMute);
  slider.addEventListener('input', () => {
    video.volume = Number(slider.value) / 100;
    video.muted = video.volume === 0;
  });
  const update = () => {
    const silent = video.muted || video.volume === 0;
    relabel(button, silent ? copy.unmute : copy.mute, silent ? 'fa-volume-xmark' : 'fa-volume-high');
    slider.value = String(silent ? 0 : Math.round(video.volume * 100));
  };
  const nudge = (delta: number) => {
    video.volume = Math.min(1, Math.max(0, Math.round((video.volume + delta) * 100) / 100));
    if (delta > 0) video.muted = false;
  };
  return { element: el('div', { class: 'flex items-center gap-1' }, [button, slider]), update, nudge, toggleMute };
}
