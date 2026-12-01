import { el, svg } from '../el';
import { safeMedia } from '../safe';
import type { Stage } from '../stage';
import { flag, text } from '../values';
import { prefersReducedMotion } from '../visitor';

const PLAY = { d: 'M8 5v14l11-7z', fill: 'currentColor' };
const PAUSE = { d: 'M7 5h4v14H7zM13 5h4v14h-4z', fill: 'currentColor' };

/** Asks the browser to play. One that refuses keeps the still, which is a whole picture by itself. */
async function play(video: HTMLVideoElement): Promise<void> {
  try {
    await video.play();
  } catch (error) {
    console.warn('website experience video was not played', error);
  }
}

/** A silent loop: moving only while it is on screen, and always with a button that stops it. */
function loop(stage: Stage, video: HTMLVideoElement): HTMLButtonElement {
  const { copy } = stage.settings;
  let wanted = true;
  let onScreen = false;
  const toggle = el('button', { type: 'button', class: 'wx-video-toggle' });

  const follow = () => {
    toggle.replaceChildren(svg('0 0 24 24', wanted ? PAUSE : PLAY));
    toggle.setAttribute('aria-label', wanted ? copy.pauseVideo : copy.playVideo);
    if (wanted && onScreen) play(video);
    else video.pause();
  };

  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    follow();
  });
  observer.observe(video);
  stage.bag.add(() => {
    observer.disconnect();
    video.pause();
  });
  stage.bag.on(toggle, 'click', () => {
    wanted = !wanted;
    stage.interact();
    follow();
  });
  follow();
  return toggle;
}

function transcript(stage: Stage): HTMLElement | null {
  const words = text(stage.values, 'video_transcript');
  if (!words) return null;
  const details = el('details', { class: 'wx-transcript' }, el('summary', {}, stage.settings.copy.transcript), el('p', {}, words));
  stage.bag.on(details, 'toggle', () => stage.interact());
  return details;
}

/**
 * A component's video. It never starts with sound: it loops silently when the
 * campaign asks for it and the visitor is fine with motion, and otherwise waits
 * for the visitor to press play.
 */
export function video(stage: Stage): { frame: HTMLElement; transcript: HTMLElement | null } {
  const src = safeMedia(stage.values.video_url);
  const poster = safeMedia(stage.values.video_poster);
  if (!src) throw new Error('video_url');
  const loops = flag(stage.values, 'video_loop') && !prefersReducedMotion();
  const player = el('video', { class: 'wx-video', src, poster, preload: 'none', playsinline: true, controls: !loops, loop: loops, muted: loops });
  // The attribute only sets the default; the property is what the browser checks before a silent start.
  player.muted = loops;
  stage.bag.add(() => {
    player.pause();
    player.removeAttribute('src');
  });
  stage.bag.on(player, 'play', () => {
    if (!loops) stage.interact();
  });
  const frame = el('div', { class: 'wx-video-frame' }, player, loops ? loop(stage, player) : null);
  return { frame, transcript: transcript(stage) };
}
