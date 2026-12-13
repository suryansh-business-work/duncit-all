// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../../lib/__tests__/apps-fixtures';
import { settle } from '../../apps/__tests__/harness';
import { createPlayer } from '../player';
import type { CaptionTrack, PlayerHooks } from '../dom';
import { fakeMedia } from './media';

const track: CaptionTrack = { language: 'en', cues: [{ start_ms: 0, end_ms: 5000, text: 'Welcome' }] };
const source = { id: 't1', src: 'https://cdn.test/v.mp4', poster: 'https://cdn.test/p.jpg', title: 'Accept a slot' };
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  document.body.innerHTML = '<div id="mount"><video controls></video></div>';
  document.documentElement.lang = 'en';
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function setup(hooks: Partial<PlayerHooks> = {}, options: { playRejects?: boolean } = {}) {
  const loadCaptions = vi.fn(async () => [track]);
  const player = createPlayer(document.getElementById('mount') as HTMLElement, copy.player, { loadCaptions, ...hooks });
  const media = fakeMedia(player.video, { duration: 100, ...options });
  const button = (label: string) => player.root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) as HTMLButtonElement;
  return { player, media, loadCaptions, button };
}

describe('createPlayer', () => {
  it('replaces the native player the page was sent with, and labels itself by the video', async () => {
    const { player, loadCaptions } = setup();
    expect(document.querySelectorAll('video')).toHaveLength(1);
    player.load(source);
    expect(player.video.getAttribute('src')).toBe(source.src);
    expect(player.video.poster).toBe(source.poster);
    expect(player.root.getAttribute('aria-label')).toBe('Video player: Accept a slot');
    expect(loadCaptions).toHaveBeenCalledWith('t1');
    await settle();
    expect(player.root.querySelector('[aria-live]')).not.toBeNull();
  });

  it('plays and pauses from its buttons, the video and the keyboard', async () => {
    const { player, button } = setup();
    player.load(source);
    button(copy.player.play).click();
    expect(player.video.paused).toBe(false);
    expect(button(copy.player.pause)).not.toBeNull();
    player.video.click();
    expect(player.video.paused).toBe(true);
    player.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true, cancelable: true }));
    expect(player.video.paused).toBe(false);
    player.play();
    await settle();
  });

  it('logs a start the browser refused', async () => {
    const { player } = setup({}, { playRejects: true });
    player.load(source);
    player.play();
    (player.root.querySelectorAll('button')[0] as HTMLButtonElement).click();
    await settle();
    expect(warn).toHaveBeenCalledWith('video did not start', expect.any(DOMException));
  });

  it('jumps back and forward by the shared step, restarts, and changes speed from keys and menu', () => {
    const { player, button } = setup();
    player.load(source);
    player.video.currentTime = 50;
    button('Forward 5 seconds').click();
    expect(player.video.currentTime).toBe(55);
    button('Back 5 seconds').click();
    expect(player.video.currentTime).toBe(50);
    const key = (name: string) => player.root.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    key('l');
    expect(player.video.currentTime).toBe(55);
    key('j');
    expect(player.video.currentTime).toBe(50);
    key('0');
    expect(player.video.currentTime).toBe(0);
    key('>');
    expect(player.video.playbackRate).toBe(1.25);
    key('<');
    expect(player.video.playbackRate).toBe(1);
    const speed = button(copy.player.speed);
    speed.click();
    const two = [...player.root.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')].find((item) => item.textContent === '2×') as HTMLButtonElement;
    two.click();
    expect(player.video.playbackRate).toBe(2);
    player.video.dispatchEvent(new Event('ratechange'));
    expect(speed.parentElement?.querySelector('[aria-checked="true"]')?.textContent).toBe('2×');
  });

  it('changes the volume and mutes from the keyboard', () => {
    const { player } = setup();
    player.load(source);
    player.video.volume = 0.5;
    const key = (name: string) => player.root.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    key('ArrowUp');
    expect(player.video.volume).toBeCloseTo(0.6);
    key('ArrowDown');
    expect(player.video.volume).toBeCloseTo(0.5);
    key('m');
    expect(player.video.muted).toBe(true);
    player.video.dispatchEvent(new Event('volumechange'));
    expect(player.root.querySelector(`button[aria-label="${copy.player.unmute}"]`)).not.toBeNull();
  });

  it('shows the time, the subtitle line and reports progress as it plays', async () => {
    const onProgress = vi.fn();
    const { player } = setup({ onProgress });
    player.load(source);
    await settle();
    const lang = player.root.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]');
    expect([...lang].map((item) => item.textContent)).toContain('English');
    player.video.currentTime = 2;
    expect(player.root.textContent).toContain('0:02 / 1:40');
    expect((player.root.querySelector('[aria-live]') as HTMLElement).textContent).toBe('Welcome');
    expect(onProgress).toHaveBeenLastCalledWith(2, 100);
    player.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true }));
    expect((player.root.querySelector('[aria-live]') as HTMLElement).hidden).toBe(true);
  });

  it('drops subtitles that arrive for a video no longer playing, and logs ones that fail', async () => {
    let finish: (tracks: CaptionTrack[]) => void = () => undefined;
    const loadCaptions = vi.fn().mockImplementationOnce(() => new Promise((resolve) => (finish = resolve))).mockImplementationOnce(async () => Promise.reject(new Error('down')));
    const { player } = setup({ loadCaptions });
    player.load(source);
    player.load({ ...source, id: 't2' });
    finish([track]);
    await settle();
    const languages = [...player.root.querySelectorAll('[role="menuitemradio"]')].map((item) => item.textContent);
    expect(languages).not.toContain('English');
    expect(languages).toContain(copy.player.captionsOff);
    expect(warn).toHaveBeenCalledWith('subtitles not loaded', expect.any(Error));
  });

  it('says when a video cannot be played, and clears that for the next one', () => {
    const { player } = setup();
    player.load(source);
    const alert = player.root.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.hidden).toBe(true);
    player.video.dispatchEvent(new Event('error'));
    expect(alert.hidden).toBe(false);
    expect(alert.textContent).toBe(copy.player.error);
    player.load(source);
    expect(alert.hidden).toBe(true);
  });

  it('shows share and download only when the page switches them on', () => {
    const { player, button } = setup();
    const share = vi.fn();
    const download = vi.fn();
    expect(button(copy.player.share).hidden).toBe(true);
    button(copy.player.share).click();
    button(copy.player.download).click();
    player.setShare(share);
    player.setDownload(download);
    expect(button(copy.player.share).hidden).toBe(false);
    button(copy.player.share).click();
    button(copy.player.download).click();
    expect(share).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(1);
    player.setShare(null);
    player.setDownload(null);
    expect(button(copy.player.download).hidden).toBe(true);
  });

  it('goes full screen and says how to leave it; logs a refusal', async () => {
    const { player, button } = setup();
    const requestFullscreen = vi.fn(async () => {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: player.root });
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    Object.assign(player.root, { requestFullscreen });
    button(copy.player.fullscreen).click();
    await settle();
    expect(button(copy.player.exitFullscreen)).not.toBeNull();
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    document.dispatchEvent(new Event('fullscreenchange'));
    Object.assign(player.root, { requestFullscreen: vi.fn(async () => Promise.reject(new Error('no'))) });
    player.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true }));
    await settle();
    expect(warn).toHaveBeenCalledWith('full screen refused', expect.any(Error));
  });

  it('offers picture-in-picture only where the browser has it, and logs a refusal', async () => {
    const { button } = setup();
    expect(button(copy.player.pip).hidden).toBe(true);
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: true });
    document.body.innerHTML = '<div id="mount"></div>';
    const { player, button: again } = setup();
    expect(again(copy.player.pip).hidden).toBe(false);
    Object.assign(player.video, { requestPictureInPicture: vi.fn(async () => Promise.reject(new Error('no'))) });
    again(copy.player.pip).click();
    await settle();
    expect(warn).toHaveBeenCalledWith('picture-in-picture refused', expect.any(Error));
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: undefined });
  });
});
