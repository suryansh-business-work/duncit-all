/**
 * The explainer videos on duncit.com's solutions pages: the site's common video
 * player (subtitles, spoken language, speed, full screen) with a playlist beside
 * it. The page is built with the videos and the player's words as JSON
 * (`[data-explainers-data]`); picking a playlist entry loads and plays it and
 * shows its title and description under the player.
 */
import type { PlayerCopy } from '../video-player/dom';
import { createPlayer } from '../video-player/player';
import type { AppVideo } from './queries';
import { loadCaptions } from './video-actions';

interface ExplainersData {
  videos: AppVideo[];
  copy: PlayerCopy;
}

export function startExplainers(root: HTMLElement): void {
  const mount = root.querySelector<HTMLElement>('[data-explainer-player]');
  const data = root.querySelector('[data-explainers-data]')?.textContent;
  if (!mount || !data) return;
  const { videos, copy } = JSON.parse(data) as ExplainersData;
  if (videos.length === 0) return;

  const url = root.dataset.graphqlUrl ?? '';
  const title = root.querySelector('[data-explainer-title]');
  const text = root.querySelector('[data-explainer-text]');
  const entries = [...root.querySelectorAll<HTMLButtonElement>('[data-explainer-video]')];
  const player = createPlayer(mount, copy, { loadCaptions: (id) => loadCaptions(url, 'TUTORIAL', id) });

  const show = (video: AppVideo): void => {
    player.load({ id: video.id, src: video.video_url, poster: video.thumbnail_url, title: video.title, spoken: video });
    if (title) title.textContent = video.title;
    if (text) text.textContent = video.description;
    for (const entry of entries) {
      if (entry.dataset.explainerVideo === video.id) entry.setAttribute('aria-current', 'true');
      else entry.removeAttribute('aria-current');
    }
  };

  show(videos[0]);
  for (const entry of entries) {
    entry.addEventListener('click', () => {
      const video = videos.find((candidate) => candidate.id === entry.dataset.explainerVideo);
      if (!video) return;
      show(video);
      player.play();
      mount.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
}

export function bootExplainers(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-explainers]')) startExplainers(root);
}
