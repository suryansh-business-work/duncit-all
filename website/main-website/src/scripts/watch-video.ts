/**
 * The watch page (pages/watch/video.astro): show the shared video at
 * /watch/<slug>, and tell the API how it is watched.
 *
 * A view begins when somebody presses play, never when the page opens. The
 * visitor's consent travels with every call, so the API knows whether it may
 * tell viewers apart.
 */
import { CONSENT_HEADER, consentHeaderValue, readWebConsent } from '@duncit/utils';
import { WatchMeter } from '../lib/watch-meter';
import { watchSlugFromPath } from '../lib/watch-path';

interface WatchCopy {
  notFound: string;
  error: string;
  titleSuffix: string;
}

interface WatchVideo {
  slug: string;
  title: string;
  description: string;
  cta_label: string;
  cta_url: string;
  media_url: string;
  mime_type: string;
  width: number;
  height: number;
}

const VIDEO = /* GraphQL */ `
  query WatchVideo($slug: String!) {
    watchVideo(slug: $slug) {
      slug
      title
      description
      cta_label
      cta_url
      media_url
      mime_type
      width
      height
    }
  }
`;
const START = /* GraphQL */ `
  mutation StartWatchVideo($slug: String!) {
    startWatchVideo(slug: $slug)
  }
`;
const REPORT = /* GraphQL */ `
  mutation RecordWatchVideo($report: WatchVideoReport!) {
    recordWatchVideo(report: $report)
  }
`;

/** How often a playing video is reported. */
const REPORT_EVERY_MS = 5000;

async function ask<T>(graphqlUrl: string, query: string, variables: object, keepalive = false): Promise<T> {
  const response = await fetch(graphqlUrl, {
    method: 'POST',
    // `keepalive` lets the last report leave with the page.
    keepalive,
    headers: { 'Content-Type': 'application/json', [CONSENT_HEADER]: consentHeaderValue(readWebConsent()) },
    body: JSON.stringify({ query, variables }),
  });
  const payload = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (!payload.data) throw new Error(payload.errors?.[0]?.message ?? `The API answered ${response.status}`);
  return payload.data;
}

/** Reports one viewing: started by the first play, then every few seconds, and as the page goes. */
function track(graphqlUrl: string, video: WatchVideo, player: HTMLVideoElement, button: HTMLElement | null): void {
  const meter = new WatchMeter();
  let view: Promise<string | null> | null = null;
  let clicked = false;

  const report = (leaving = false): void => {
    if (!view) return;
    const figures = meter.figures;
    view
      .then((key) => (key ? ask(graphqlUrl, REPORT, { report: { view: key, ...figures, cta_clicked: clicked } }, leaving) : null))
      // A view that could not be counted is no reason to disturb the person watching.
      .catch((error: unknown) => console.warn('view not counted', error));
  };
  player.addEventListener('play', () => {
    view ??= ask<{ startWatchVideo: string | null }>(graphqlUrl, START, { slug: video.slug }).then((data) => data.startWatchVideo);
  });
  player.addEventListener('timeupdate', () => meter.tick(player.currentTime));
  player.addEventListener('seeking', () => meter.pause());
  player.addEventListener('pause', () => {
    meter.pause();
    report();
  });
  button?.addEventListener('click', () => {
    clicked = true;
    // A press of the button without pressing play is a click of somebody who came, too.
    view ??= ask<{ startWatchVideo: string | null }>(graphqlUrl, START, { slug: video.slug }).then((data) => data.startWatchVideo);
    report(true);
  });
  globalThis.setInterval(() => {
    if (!player.paused) report();
  }, REPORT_EVERY_MS);
  globalThis.addEventListener('pagehide', () => report(true));
}

/** The link in the video lasts minutes; a page left open longer asks for a new one and plays on from where it was. */
function refreshLink(graphqlUrl: string, slug: string, player: HTMLVideoElement): void {
  let tried = 0;
  player.addEventListener('error', () => {
    if (tried >= 3) return;
    tried += 1;
    const at = player.currentTime;
    ask<{ watchVideo: WatchVideo | null }>(graphqlUrl, VIDEO, { slug })
      .then(({ watchVideo }) => {
        if (!watchVideo) return;
        player.src = watchVideo.media_url;
        player.currentTime = at;
      })
      .catch((error: unknown) => console.warn('video link not renewed', error));
  });
}

function buttonFor(video: WatchVideo): HTMLAnchorElement | null {
  if (!video.cta_url.startsWith('https://') || !video.cta_label) return null;
  const link = document.createElement('a');
  link.href = video.cta_url;
  link.textContent = video.cta_label;
  link.className =
    'inline-flex min-h-12 items-center justify-center rounded-full bg-primary-dark px-8 font-head text-base font-bold text-white transition duration-300 ease-soft hover:-translate-y-0.5';
  return link;
}

function show(root: HTMLElement, video: WatchVideo): { player: HTMLVideoElement; button: HTMLAnchorElement | null } {
  const player = document.createElement('video');
  player.src = video.media_url;
  player.controls = true;
  player.playsInline = true;
  player.preload = 'metadata';
  player.setAttribute('aria-label', video.title);
  player.className = 'mx-auto max-h-[80vh] w-auto max-w-full rounded-card bg-frame shadow-lift';
  if (video.width > 0 && video.height > 0) player.style.aspectRatio = `${video.width} / ${video.height}`;
  const about = document.createElement('p');
  about.className = 'mt-6 text-center text-lg';
  about.textContent = video.description;
  const button = buttonFor(video);
  const action = document.createElement('div');
  action.className = 'not-prose mt-6 flex justify-center';
  if (button) action.append(button);
  root.replaceChildren(player, ...(video.description ? [about] : []), action);
  return { player, button };
}

function say(root: HTMLElement, text: string): void {
  const note = document.createElement('p');
  note.className = 'text-center text-lg';
  note.setAttribute('role', 'status');
  note.textContent = text;
  root.replaceChildren(note);
}

export async function loadWatchVideo(graphqlUrl: string): Promise<void> {
  const root = document.getElementById('watchVideo');
  if (!root) return;
  const copy = JSON.parse(root.dataset.copy ?? '{}') as WatchCopy;
  const slug = watchSlugFromPath(globalThis.location.pathname);
  try {
    const { watchVideo } = slug ? await ask<{ watchVideo: WatchVideo | null }>(graphqlUrl, VIDEO, { slug }) : { watchVideo: null };
    if (!watchVideo) {
      say(root, copy.notFound);
      return;
    }
    const heading = document.querySelector('[data-page-heading]');
    if (heading) heading.textContent = watchVideo.title;
    document.title = `${watchVideo.title} | ${copy.titleSuffix}`;
    const { player, button } = show(root, watchVideo);
    track(graphqlUrl, watchVideo, player, button);
    refreshLink(graphqlUrl, watchVideo.slug, player);
  } catch (error) {
    console.error('watch page', error);
    say(root, copy.error);
  }
}
