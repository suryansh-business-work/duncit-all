// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../../lib/__tests__/apps-fixtures';
import { settle } from '../../apps/__tests__/harness';
import { AUDIO_PREF_KEY, createAudioLanguage } from '../audio';
import { createPlayer } from '../player';
import { fakeMedia } from './media';

const EN = 'https://cdn.test/v.mp4';
const HI = 'https://cdn.test/v-hi.mp4';
const spoken = { language: 'en', video_url: EN, audio_versions: [{ language: 'hi', video_url: HI }] };
const onlyEnglish = { ...spoken, audio_versions: [] };
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  document.body.innerHTML = '<div id="mount"></div>';
  document.documentElement.lang = 'en';
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.lang = '';
});

describe('the spoken-language button', () => {
  it('stays hidden for a video with one language, and does nothing if pressed', () => {
    const onSwitch = vi.fn();
    const audio = createAudioLanguage(copy.player, onSwitch);
    expect(audio.button.hidden).toBe(true);
    audio.button.click();
    expect(audio.open(EN, undefined)).toBe(EN);
    expect(audio.button.hidden).toBe(true);
    expect(audio.open(EN, onlyEnglish)).toBe(EN);
    expect(audio.button.hidden).toBe(true);
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('names the language heard, moves to the other one and back, and remembers it for the next video', () => {
    const onSwitch = vi.fn();
    const audio = createAudioLanguage(copy.player, onSwitch);
    expect(audio.open(EN, spoken)).toBe(EN);
    expect(audio.button.hidden).toBe(false);
    expect(audio.button.textContent).toBe('English');
    expect(audio.button.getAttribute('aria-label')).toBe('Language: English');
    audio.button.click();
    expect(onSwitch).toHaveBeenLastCalledWith(HI);
    expect(audio.button.textContent).toBe('हिन्दी');
    expect(audio.button.title).toBe('Language: हिन्दी');
    expect(localStorage.getItem(AUDIO_PREF_KEY)).toBe('hi');
    expect(createAudioLanguage(copy.player, onSwitch).open(EN, spoken)).toBe(HI);
    audio.button.click();
    expect(onSwitch).toHaveBeenLastCalledWith(EN);
    expect(localStorage.getItem(AUDIO_PREF_KEY)).toBe('en');
  });

  it('opens in the page\'s language the first time', () => {
    document.documentElement.lang = 'hi-IN';
    expect(createAudioLanguage(copy.player, vi.fn()).open(EN, spoken)).toBe(HI);
  });

  it('still switches where the browser blocks storage, and logs it', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const onSwitch = vi.fn();
    const audio = createAudioLanguage(copy.player, onSwitch);
    expect(audio.open(EN, spoken)).toBe(EN);
    audio.button.click();
    expect(onSwitch).toHaveBeenCalledWith(HI);
    expect(warn).toHaveBeenCalledWith('audio preference unavailable', expect.any(Error));
    expect(warn).toHaveBeenCalledWith('audio preference not kept', expect.any(Error));
  });
});

describe('switching the language in the player', () => {
  function setup(playRejects = false) {
    const player = createPlayer(document.getElementById('mount') as HTMLElement, copy.player, { loadCaptions: async () => [] });
    const media = fakeMedia(player.video, { duration: 100, playRejects });
    const source = { id: 't1', src: EN, poster: '', title: 'Accept a slot', spoken };
    player.load(source);
    const button = player.root.querySelector<HTMLButtonElement>('button[aria-label^="Language:"]') as HTMLButtonElement;
    // The browser starts a new recording at zero, at normal speed, and says when it knows its length.
    const ready = () => {
      player.video.currentTime = 0;
      player.video.playbackRate = 1;
      player.video.dispatchEvent(new Event('loadedmetadata'));
    };
    return { player, media, source, button, ready };
  }
  const src = (video: HTMLVideoElement) => video.getAttribute('src');

  it('goes on at the same second and speed, still playing', () => {
    const { player, media, button, ready } = setup();
    player.play();
    player.video.currentTime = 42;
    player.video.playbackRate = 1.5;
    media.play.mockClear();
    button.click();
    expect(src(player.video)).toBe(HI);
    expect(media.play).toHaveBeenCalledTimes(1);
    ready();
    expect([player.video.currentTime, player.video.playbackRate, player.video.paused]).toEqual([42, 1.5, false]);
  });

  it('keeps its place when tapped again before the first recording is ready', () => {
    const { player, button, ready } = setup();
    player.video.currentTime = 42;
    button.click();
    player.video.currentTime = 0;
    button.click();
    expect(src(player.video)).toBe(EN);
    ready();
    expect(player.video.currentTime).toBe(42);
  });

  it('stays paused when it was paused, and starts over a video that had ended', () => {
    const { player, media, button, ready } = setup();
    player.video.currentTime = 100;
    Object.defineProperty(player.video, 'ended', { configurable: true, value: true });
    button.click();
    ready();
    expect(player.video.currentTime).toBe(0);
    expect(media.play).not.toHaveBeenCalled();
  });

  it('does not carry the place over to another video', () => {
    const { player, source, button, ready } = setup();
    player.video.currentTime = 42;
    button.click();
    player.load({ ...source, id: 't2' });
    expect(src(player.video)).toBe(HI);
    ready();
    expect(player.video.currentTime).toBe(0);
  });

  it('logs a start the browser refused', async () => {
    const { player, button } = setup(true);
    Object.defineProperty(player.video, 'paused', { configurable: true, value: false });
    button.click();
    await settle();
    expect(warn).toHaveBeenCalledWith('video did not start', expect.any(DOMException));
  });
});
