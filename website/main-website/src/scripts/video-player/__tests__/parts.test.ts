// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../../lib/__tests__/apps-fixtures';
import { controlButton, relabel } from '../dom';
import { handlePlayerKey, type PlayerActions } from '../keyboard';
import { createMenu } from '../menu';
import { pipSupported, toggleFullscreen, togglePip } from '../screen';
import { createSeekBar, SEEK_STEPS } from '../seek-bar';
import { createVolume } from '../volume';
import { fakeMedia } from './media';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const press = (key: string, target: Element = document.body, extra: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...extra });
  Object.defineProperty(event, 'target', { value: target });
  return event;
};

describe('control buttons', () => {
  it('are labelled buttons whose label and glyph can change', () => {
    const button = controlButton('Play', 'fa-play');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Play');
    relabel(button, 'Pause', 'fa-pause');
    expect(button.getAttribute('aria-label')).toBe('Pause');
    expect(button.title).toBe('Pause');
    expect(button.querySelector('i')?.className).toContain('fa-pause');
  });
});

describe('keyboard', () => {
  const actions = () => Object.fromEntries(['toggle', 'back', 'forward', 'volumeUp', 'volumeDown', 'mute', 'fullscreen', 'captions', 'slower', 'faster', 'restart'].map((name) => [name, vi.fn()])) as unknown as PlayerActions & Record<string, ReturnType<typeof vi.fn>>;

  it('runs the action a shortcut stands for and keeps the key from scrolling the page', () => {
    const all = actions();
    const event = press('K');
    expect(handlePlayerKey(event, all)).toBe(true);
    expect(all.toggle).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
    handlePlayerKey(press('ArrowRight'), all);
    expect(all.forward).toHaveBeenCalled();
  });

  it('leaves alone unknown keys, keys with a modifier, typing, sliders, and a button\'s own Space / Enter', () => {
    const all = actions();
    expect(handlePlayerKey(press('x'), all)).toBe(false);
    expect(handlePlayerKey(press('k', document.body, { ctrlKey: true }), all)).toBe(false);
    expect(handlePlayerKey(press('k', document.body, { metaKey: true }), all)).toBe(false);
    expect(handlePlayerKey(press('k', document.body, { altKey: true }), all)).toBe(false);
    expect(handlePlayerKey(press('ArrowLeft', document.createElement('input')), all)).toBe(false);
    expect(handlePlayerKey(press('k', document.createElement('textarea')), all)).toBe(false);
    expect(handlePlayerKey(press('k', document.createElement('select')), all)).toBe(false);
    expect(handlePlayerKey(press(' ', document.createElement('button')), all)).toBe(false);
    expect(handlePlayerKey(press('Enter', document.createElement('button')), all)).toBe(false);
    expect(handlePlayerKey(press('m', document.createElement('button')), all)).toBe(true);
    const orphan = new KeyboardEvent('keydown', { key: 'f' });
    expect(handlePlayerKey(orphan, all)).toBe(true);
    expect(all.fullscreen).toHaveBeenCalled();
    expect(all.toggle).not.toHaveBeenCalled();
  });
});

describe('menu', () => {
  const setup = () => {
    const picked = vi.fn();
    const menu = createMenu<number>('Speed', 'fa-gauge', picked);
    document.body.append(menu.root);
    menu.setOptions([{ value: 1, label: 'Normal' }, { value: 2, label: '2×' }, { value: 3, label: '3×' }], 1);
    const list = menu.root.querySelector('[role="menu"]') as HTMLElement;
    const items = () => [...list.querySelectorAll<HTMLButtonElement>('button')];
    return { picked, menu, list, items };
  };

  it('opens on its button with the checked choice focused, and picks one', () => {
    const { picked, menu, list, items } = setup();
    expect(list.hidden).toBe(true);
    menu.button.click();
    expect(list.hidden).toBe(false);
    expect(menu.button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(items()[0]);
    expect(items()[0].getAttribute('aria-checked')).toBe('true');
    items()[1].click();
    expect(picked).toHaveBeenCalledWith(2);
    expect(list.hidden).toBe(true);
    expect(document.activeElement).toBe(menu.button);
    menu.setCurrent(2);
    expect(items()[1].getAttribute('aria-checked')).toBe('true');
    expect(items()[0].getAttribute('aria-checked')).toBe('false');
  });

  it('moves with the arrow keys round the ends, closes on Escape and on a click elsewhere', () => {
    const { menu, list, items } = setup();
    menu.button.click();
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(items()[2]);
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(items()[0]);
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(list.hidden).toBe(false);
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(list.hidden).toBe(true);
    expect(document.activeElement).toBe(menu.button);
    menu.button.click();
    menu.button.click();
    expect(list.hidden).toBe(true);
    menu.button.click();
    menu.root.click();
    expect(list.hidden).toBe(false);
    document.body.click();
    expect(list.hidden).toBe(true);
    menu.button.click();
    menu.close();
    expect(menu.button.getAttribute('aria-expanded')).toBe('false');
  });

  it('opens with nothing focused when no choice is checked', () => {
    const { menu, items } = setup();
    menu.setCurrent(9);
    menu.button.click();
    expect(items().some((item) => item === document.activeElement)).toBe(false);
  });
});

describe('seek bar', () => {
  it('follows the video, draws the loaded part and says the time to screen readers', () => {
    const video = document.createElement('video');
    const media = fakeMedia(video, { duration: 100 });
    const bar = createSeekBar(video, 'Seek');
    const input = bar.element.querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('Seek');
    video.currentTime = 25;
    media.setBuffered([[0, 10], [20, 60]]);
    bar.update();
    expect(input.value).toBe(String(SEEK_STEPS / 4));
    expect(input.getAttribute('aria-valuetext')).toBe('0:25 / 1:40');
    expect((bar.element.querySelector('[aria-hidden] > div') as HTMLElement).style.width).toBe('60%');
  });

  it('moves the video when dragged, kept inside it', () => {
    const video = document.createElement('video');
    fakeMedia(video, { duration: 200 });
    const input = createSeekBar(video, 'Seek').element.querySelector('input') as HTMLInputElement;
    input.value = '500';
    input.dispatchEvent(new Event('input'));
    expect(video.currentTime).toBe(100);
  });

  it('shows the time under the pointer, and hides it when the pointer leaves', () => {
    const video = document.createElement('video');
    fakeMedia(video, { duration: 120 });
    const bar = createSeekBar(video, 'Seek');
    const input = bar.element.querySelector('input') as HTMLInputElement;
    const tip = bar.element.querySelector('span') as HTMLElement;
    vi.spyOn(input, 'getBoundingClientRect').mockReturnValue({ left: 10, width: 100 } as DOMRect);
    input.dispatchEvent(new MouseEvent('pointermove', { clientX: 60 }));
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toBe('1:00');
    expect(tip.style.left).toBe('50%');
    input.dispatchEvent(new MouseEvent('pointermove', { clientX: 500 }));
    expect(tip.style.left).toBe('100%');
    input.dispatchEvent(new MouseEvent('pointerleave'));
    expect(tip.hidden).toBe(true);
  });

  it('shows nothing while the length is unknown or the bar has no width', () => {
    const video = document.createElement('video');
    const media = fakeMedia(video);
    const bar = createSeekBar(video, 'Seek');
    const input = bar.element.querySelector('input') as HTMLInputElement;
    const tip = bar.element.querySelector('span') as HTMLElement;
    const box = vi.spyOn(input, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 100 } as DOMRect);
    input.dispatchEvent(new MouseEvent('pointermove', { clientX: 50 }));
    expect(tip.hidden).toBe(true);
    bar.update();
    expect(input.value).toBe('0');
    expect(input.getAttribute('aria-valuetext')).toBe('0:00 / 0:00');
    media.setDuration(10);
    box.mockReturnValue({ left: 0, width: 0 } as DOMRect);
    input.dispatchEvent(new MouseEvent('pointermove', { clientX: 50 }));
    expect(tip.hidden).toBe(true);
  });
});

describe('volume', () => {
  it('mutes and unmutes, and says which', () => {
    const video = document.createElement('video');
    const volume = createVolume(video, copy.player);
    video.addEventListener('volumechange', volume.update);
    const button = volume.element.querySelector('button') as HTMLButtonElement;
    const slider = volume.element.querySelector('input') as HTMLInputElement;
    button.click();
    expect(video.muted).toBe(true);
    volume.update();
    expect(button.getAttribute('aria-label')).toBe(copy.player.unmute);
    expect(slider.value).toBe('0');
    volume.toggleMute();
    volume.update();
    expect(button.getAttribute('aria-label')).toBe(copy.player.mute);
    expect(slider.value).toBe('100');
  });

  it('sets the volume from the slider, muting at zero', () => {
    const video = document.createElement('video');
    const volume = createVolume(video, copy.player);
    const slider = volume.element.querySelector('input') as HTMLInputElement;
    slider.value = '40';
    slider.dispatchEvent(new Event('input'));
    expect(video.volume).toBeCloseTo(0.4);
    expect(video.muted).toBe(false);
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(video.muted).toBe(true);
    volume.update();
    expect(slider.value).toBe('0');
  });

  it('nudges up (unmuting) and down, within 0..1', () => {
    const video = document.createElement('video');
    const volume = createVolume(video, copy.player);
    video.muted = true;
    video.volume = 0.95;
    volume.nudge(0.1);
    expect(video.volume).toBe(1);
    expect(video.muted).toBe(false);
    video.volume = 0.05;
    video.muted = true;
    volume.nudge(-0.1);
    expect(video.volume).toBe(0);
    expect(video.muted).toBe(true);
  });
});

describe('screen', () => {
  it('enters full screen, and leaves it when something is full screen', async () => {
    const target = document.createElement('div');
    const request = vi.fn(async () => undefined);
    Object.assign(target, { requestFullscreen: request });
    await toggleFullscreen(target);
    expect(request).toHaveBeenCalled();
    const exit = vi.fn(async () => undefined);
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: target });
    Object.assign(document, { exitFullscreen: exit });
    await toggleFullscreen(target);
    expect(exit).toHaveBeenCalled();
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
  });

  it('knows whether picture-in-picture is offered, and enters / leaves it', async () => {
    expect(pipSupported()).toBe(false);
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: true });
    expect(pipSupported()).toBe(true);
    const video = document.createElement('video');
    const request = vi.fn(async () => ({}));
    Object.assign(video, { requestPictureInPicture: request });
    await togglePip(video);
    expect(request).toHaveBeenCalled();
    const exit = vi.fn(async () => undefined);
    Object.defineProperty(document, 'pictureInPictureElement', { configurable: true, value: video });
    Object.assign(document, { exitPictureInPicture: exit });
    await togglePip(video);
    expect(exit).toHaveBeenCalled();
    Object.defineProperty(document, 'pictureInPictureElement', { configurable: true, value: null });
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: undefined });
  });
});
