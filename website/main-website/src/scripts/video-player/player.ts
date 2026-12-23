/**
 * duncit.com's common video player: a `<video>` with its own controls on the
 * shared core in @duncit/utils, so it behaves like the Learnings players in
 * mWeb and the app — play/pause, back/forward, a seek bar with the loaded part
 * and the time under the pointer, volume, speed, the spoken language,
 * English/Hindi subtitles, full screen, picture-in-picture where the browser has it, keyboard shortcuts,
 * and share/download buttons the page switches on.
 */
import { interpolate } from '@duncit/i18n';
import { formatTutorialDuration, PLAYBACK_RATES, seekBy, stepPlaybackRate, TUTORIAL_SEEK_STEP } from '@duncit/utils';
import { el, icon } from '../survey/dom';
import { createAudioLanguage } from './audio';
import { createCaptions } from './captions';
import { controlButton, relabel, type PlayerCopy, type PlayerHooks, type PlayerSource } from './dom';
import { handlePlayerKey } from './keyboard';
import { createMenu } from './menu';
import { pipSupported, toggleFullscreen, togglePip } from './screen';
import { createSeekBar } from './seek-bar';
import { createVolume, VOLUME_STEP } from './volume';

export interface VideoPlayer {
  root: HTMLElement;
  video: HTMLVideoElement;
  load: (source: PlayerSource) => void;
  play: () => void;
  /** Shows the share / download button wired to `action`, or hides it (null). */
  setShare: (action: (() => void) | null) => void;
  setDownload: (action: (() => void) | null) => void;
}

const warn = (where: string) => (error: unknown) => console.warn(where, error);

export function createPlayer(mount: HTMLElement, copy: PlayerCopy, hooks: PlayerHooks): VideoPlayer {
  const video = el('video', { class: 'block aspect-video w-full bg-frame object-contain', attrs: { playsinline: true, preload: 'metadata' } });
  const root = el('div', { class: 'group @container relative overflow-hidden rounded-card bg-frame shadow-lift focus-visible:outline-3 focus-visible:outline-primary', attrs: { tabindex: 0, role: 'region' } });
  const captions = createCaptions(copy);
  const seek = createSeekBar(video, copy.seek);
  const volume = createVolume(video, copy);
  const playButton = controlButton(copy.play, 'fa-play');
  const bigPlay = el('button', {
    class: 'absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-dark text-2xl text-white shadow-lift transition hover:scale-105 focus-visible:outline-3 focus-visible:outline-white',
    attrs: { type: 'button', 'aria-label': copy.play },
  }, [icon('fa-play')]);
  const backButton = controlButton(interpolate(copy.back, { seconds: TUTORIAL_SEEK_STEP }), 'fa-rotate-left');
  const forwardButton = controlButton(interpolate(copy.forward, { seconds: TUTORIAL_SEEK_STEP }), 'fa-rotate-right');
  const time = el('span', { class: 'px-2 font-head text-xs font-bold whitespace-nowrap text-white tabular-nums', text: '0:00 / 0:00' });
  const speed = createMenu<number>(copy.speed, 'fa-gauge-high', (rate) => {
    video.playbackRate = rate;
  });
  speed.setOptions(PLAYBACK_RATES.map((rate) => ({ value: rate, label: rate === 1 ? copy.normalSpeed : `${rate}×` })), 1);
  let resume: { at: number; playbackRate: number } | null = null;
  /** The same video in another language takes over at the same second, still playing if it was. */
  const switchTo = (src: string) => {
    const { paused, playbackRate } = video;
    // A second tap before the first recording is ready keeps the place noted then.
    resume ??= { at: video.ended ? 0 : video.currentTime, playbackRate };
    error.hidden = true;
    video.src = src;
    if (!paused) video.play().catch(warn('video did not start'));
  };
  video.addEventListener('loadedmetadata', () => {
    if (!resume) return;
    video.currentTime = resume.at;
    video.playbackRate = resume.playbackRate;
    resume = null;
  });
  const audio = createAudioLanguage(copy, switchTo);
  const shareButton = controlButton(copy.share, 'fa-share-nodes');
  const downloadButton = controlButton(copy.download, 'fa-download');
  const pipButton = controlButton(copy.pip, 'fa-clone');
  const fullButton = controlButton(copy.fullscreen, 'fa-expand');
  const error = el('p', { class: 'absolute inset-x-4 top-4 rounded-xl bg-frame/90 p-3 text-center font-head text-sm font-bold text-white', text: copy.error, attrs: { role: 'alert', hidden: true } });
  let shareAction: (() => void) | null = null;
  let downloadAction: (() => void) | null = null;
  let currentId = '';
  shareButton.hidden = true;
  downloadButton.hidden = true;
  pipButton.hidden = !pipSupported();

  const toggle = () => {
    if (video.paused) video.play().catch(warn('video did not start'));
    else video.pause();
  };
  const actions = {
    toggle,
    back: () => (video.currentTime = seekBy(video.currentTime, -TUTORIAL_SEEK_STEP, video.duration)),
    forward: () => (video.currentTime = seekBy(video.currentTime, TUTORIAL_SEEK_STEP, video.duration)),
    volumeUp: () => volume.nudge(VOLUME_STEP),
    volumeDown: () => volume.nudge(-VOLUME_STEP),
    mute: () => volume.toggleMute(),
    fullscreen: () => {
      toggleFullscreen(root).catch(warn('full screen refused'));
    },
    captions: () => captions.toggle(),
    slower: () => (video.playbackRate = stepPlaybackRate(video.playbackRate, -1)),
    faster: () => (video.playbackRate = stepPlaybackRate(video.playbackRate, 1)),
    restart: () => (video.currentTime = 0),
  };

  playButton.addEventListener('click', toggle);
  bigPlay.addEventListener('click', toggle);
  video.addEventListener('click', toggle);
  backButton.addEventListener('click', actions.back);
  forwardButton.addEventListener('click', actions.forward);
  fullButton.addEventListener('click', actions.fullscreen);
  pipButton.addEventListener('click', () => {
    togglePip(video).catch(warn('picture-in-picture refused'));
  });
  shareButton.addEventListener('click', () => shareAction?.());
  downloadButton.addEventListener('click', () => downloadAction?.());
  root.addEventListener('keydown', (event) => handlePlayerKey(event, actions));

  const playing = () => {
    const paused = video.paused;
    relabel(playButton, paused ? copy.play : copy.pause, paused ? 'fa-play' : 'fa-pause');
    bigPlay.hidden = !paused;
  };
  const tick = () => {
    seek.update();
    time.textContent = `${formatTutorialDuration(video.currentTime)} / ${formatTutorialDuration(video.duration)}`;
    captions.render(video.currentTime * 1000);
    hooks.onProgress?.(video.currentTime, video.duration);
  };
  video.addEventListener('play', playing);
  video.addEventListener('pause', playing);
  for (const name of ['timeupdate', 'progress', 'durationchange', 'seeked']) video.addEventListener(name, tick);
  video.addEventListener('volumechange', volume.update);
  video.addEventListener('ratechange', () => speed.setCurrent(video.playbackRate));
  video.addEventListener('error', () => {
    error.hidden = false;
  });
  document.addEventListener('fullscreenchange', () => {
    const full = document.fullscreenElement === root;
    relabel(fullButton, full ? copy.exitFullscreen : copy.fullscreen, full ? 'fa-compress' : 'fa-expand');
  });

  // In a narrow player (a phone) the controls sit under the picture, on two lines, so none is cut off and none covers it; a player 40rem wide or more has them over its foot.
  const bar = el('div', { class: 'relative px-3 pt-2 pb-2 @min-[40rem]:absolute @min-[40rem]:inset-x-0 @min-[40rem]:bottom-0 @min-[40rem]:bg-linear-to-t @min-[40rem]:from-frame/90 @min-[40rem]:to-transparent @min-[40rem]:pt-8' }, [
    seek.element,
    el('div', { class: 'flex flex-wrap items-center gap-0.5 @min-[40rem]:flex-nowrap' }, [
      playButton,
      backButton,
      forwardButton,
      volume.element,
      time,
      el('span', { class: 'flex-1' }),
      audio.button,
      speed.root,
      captions.menu.root,
      shareButton,
      downloadButton,
      pipButton,
      fullButton,
    ]),
  ]);
  root.append(el('div', { class: 'relative' }, [video, captions.overlay, bigPlay, error]), bar);
  mount.replaceChildren(root);

  const load = (source: PlayerSource) => {
    currentId = source.id;
    resume = null;
    error.hidden = true;
    video.src = audio.open(source.src, source.spoken);
    video.poster = source.poster;
    root.setAttribute('aria-label', interpolate(copy.label, { title: source.title }));
    captions.setTracks([]);
    hooks
      .loadCaptions(source.id)
      .then((tracks) => {
        if (currentId === source.id) captions.setTracks(tracks);
      })
      .catch(warn('subtitles not loaded'));
    playing();
    tick();
  };

  return {
    root,
    video,
    load,
    play: () => {
        video.play().catch(warn('video did not start'));
      },
    setShare: (action) => {
      shareAction = action;
      shareButton.hidden = action === null;
    },
    setDownload: (action) => {
      downloadAction = action;
      downloadButton.hidden = action === null;
    },
  };
}
