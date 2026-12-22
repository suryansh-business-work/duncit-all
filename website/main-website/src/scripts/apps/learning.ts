/**
 * "Learning videos" on an app's page: the player on the left, the playlist on
 * the right, and under the player the video's title, "Video n of N · length",
 * Done / Remaining / Total, details, save, the description and "Next video";
 * the comments at the foot of the page follow the playing video. A ?v=<id>
 * link opens that video. Plays and watches are counted for a signed-in member,
 * as in the app; a visitor's progress stays on the page.
 */
import { fireAndForget, logs } from '@duncit/logs';
import { hasStartedTutorial, hasWatchedEnough, playlistProgress } from '@duncit/utils';
import { appDetailPath } from '../../lib/apps-page';
import { learningDetails, playlistHtml, selectedVideoId } from '../../lib/apps-render';
import { el } from '../survey/dom';
import { createPlayer } from '../video-player/player';
import { askApi } from './api';
import { createComments } from './comments';
import type { AppPageCopy } from '../../lib/apps-copy';
import { OPTIONS, TOGGLE_SAVE, type AppVideo, type VideoOptions } from './queries';
import { isSignedIn } from './session';
import { shareLink } from './share';
import { toast } from './toast';
import { downloadVideo, loadCaptions, record } from './video-actions';

export interface LearningDeps {
  url: string;
  appId: string;
  /** The page's own address word, for shared links. */
  slug: string;
  origin: string;
  copy: AppPageCopy;
  signIn: () => Promise<boolean>;
  /** The videos again, with the member's own saved / watched flags after a sign-in. */
  reload: () => Promise<AppVideo[]>;
}

const pick = <T extends HTMLElement>(root: ParentNode, name: string): T => root.querySelector<T>(`[data-learning-${name}]`) as T;

export function startLearning(section: HTMLElement, videos: readonly AppVideo[], deps: LearningDeps): void {
  const { url, copy } = deps;
  const ids = videos.map((video) => video.id);
  const watched = new Set(videos.filter((video) => video.watched_by_me).map((video) => video.id));
  const saved = new Set(videos.filter((video) => video.saved_by_me).map((video) => video.id));
  const played = new Set<string>();
  const [save, info, next, about] = [pick<HTMLButtonElement>(section, 'save'), pick<HTMLButtonElement>(section, 'info'), pick<HTMLButtonElement>(section, 'next'), pick(section, 'about')];
  let options: VideoOptions | null = null;
  let currentId = '';
  const current = () => videos.find((video) => video.id === currentId) as AppVideo;

  const onProgress = (position: number, duration: number) => {
    const signed = isSignedIn();
    if (signed && !played.has(currentId) && hasStartedTutorial(position)) {
      played.add(currentId);
      record(url, 'play', currentId);
    }
    if (watched.has(currentId) || !hasWatchedEnough(position, duration)) return;
    watched.add(currentId);
    if (signed) record(url, 'watched', currentId);
    drawDetails();
  };
  const player = createPlayer(pick(section, 'player'), copy.player, { loadCaptions: (id) => loadCaptions(url, 'TUTORIAL', id), onProgress });
  // The comments sit at the foot of the page, after the app's details; they show once there is a video to talk about.
  const commentsBox = document.querySelector<HTMLElement>('[data-app-comments]') as HTMLElement;
  commentsBox.hidden = false;
  const comments = createComments(pick(commentsBox, 'comments'), { url, copy: copy.comments, signIn: deps.signIn, onAuthChange: () => fireAndForget(applyAuth(true, true), logs.website.duncit, 'apps', 'learning') });

  const drawSave = () => {
    const on = saved.has(currentId);
    save.hidden = !(isSignedIn() && options?.allow_save);
    save.setAttribute('aria-pressed', String(on));
    save.title = on ? copy.learning.saved : copy.learning.save;
    save.replaceChildren(el('i', { class: `${on ? 'fa-solid' : 'fa-regular'} fa-star`, attrs: { 'aria-hidden': 'true' } }), el('span', { class: 'sr-only', text: save.title }));
  };
  function drawDetails(): void {
    const details = learningDetails({ videos, currentId, watched }, copy.learning);
    const { progress } = details;
    pick(section, 'title').textContent = details.title;
    pick(section, 'meta').textContent = details.meta;
    pick(section, 'done').textContent = String(progress.done);
    pick(section, 'remaining').textContent = String(progress.remaining);
    pick(section, 'total').textContent = String(progress.total);
    pick(section, 'description').textContent = details.video.description;
    about.replaceChildren(...details.about.map((text) => el('p', { text })));
    next.disabled = progress.nextId === null;
    drawSave();
    pick(section, 'list').innerHTML = playlistHtml({ videos, currentId, watched }, copy.learning);
  }

  const share = () => {
    const id = currentId;
    shareLink(`${deps.origin}${appDetailPath(deps.slug)}?v=${encodeURIComponent(id)}`, current().title, copy).then((ok) => {
      if (ok && isSignedIn()) record(url, 'share', id);
    });
  };
  const download = () => {
    downloadVideo(url, currentId).catch((error: unknown) => {
      console.warn('video not downloaded', error);
      toast(copy.downloadFailed);
    });
  };
  const drawActions = () => {
    const signed = isSignedIn();
    player.setShare(!signed || options?.allow_share !== false ? share : null);
    player.setDownload(signed && options?.allow_download ? download : null);
    comments.setAllowed(!signed || options?.allow_comments !== false);
    drawSave();
  };

  async function applyAuth(reload: boolean, refreshComments: boolean): Promise<void> {
    options = isSignedIn()
      ? await askApi<{ tutorialOptions: VideoOptions }>(url, OPTIONS).then(
          (data) => data.tutorialOptions,
          (error: unknown) => {
            console.warn('video options not loaded', error);
            return null;
          },
        )
      : null;
    if (reload) {
      const fresh = await deps.reload().catch((error: unknown) => {
        console.warn('video flags not reloaded', error);
        return [];
      });
      for (const row of fresh) {
        if (row.watched_by_me) watched.add(row.id);
        if (row.saved_by_me) saved.add(row.id);
        else saved.delete(row.id);
      }
    }
    if (refreshComments) comments.refresh();
    drawActions();
    drawDetails();
  }

  function select(id: string, autoplay: boolean): void {
    currentId = id;
    const video = current();
    player.load({ id, src: video.video_url, poster: video.thumbnail_url, title: video.title, spoken: video });
    drawDetails();
    comments.show(id);
    history.replaceState(null, '', `${location.pathname}?v=${encodeURIComponent(id)}`);
    if (autoplay) player.play();
  }

  save.addEventListener('click', () => {
    const id = currentId;
    askApi<{ toggleTutorialSave: { saved: boolean } }>(url, TOGGLE_SAVE, { tutorial_id: id })
      .then(({ toggleTutorialSave }) => {
        if (toggleTutorialSave.saved) saved.add(id);
        else saved.delete(id);
        drawSave();
      })
      .catch((error: unknown) => {
        console.warn('video not saved', error);
        toast(copy.learning.saveFailed);
      });
  });
  info.addEventListener('click', () => {
    about.hidden = !about.hidden;
    info.setAttribute('aria-expanded', String(!about.hidden));
  });
  next.addEventListener('click', () => {
    const { nextId } = playlistProgress(ids, watched, currentId);
    if (nextId) select(nextId, true);
  });

  pick(section, 'list').addEventListener('click', (event) => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-video-id]')?.dataset.videoId;
    if (id) select(id, true);
  });

  select(selectedVideoId(videos, new URLSearchParams(location.search).get('v')), false);
  // The server draws the list as a visitor sees it; a member signed in from before gets their own saved / watched marks.
  fireAndForget(applyAuth(isSignedIn(), false), logs.website.duncit, 'apps', 'learning');
}
