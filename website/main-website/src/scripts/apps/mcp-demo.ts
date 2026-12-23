/**
 * The demo videos on duncit.com/solutions/mcp: the Learnings that show a
 * partner connecting Claude or ChatGPT (topic `partners-mcp`), read from the
 * studio apps' lists in one request, in the same player and subtitles as an
 * app's page, with a short list to pick one when there are several. The
 * section stays hidden when none is published or the API cannot be asked, so
 * there is never an empty box.
 */
import { formatTutorialDuration, PARTNER_MCP_PAGE_SIZE, partnerMcpVideos, partnerMcpVideosQuery, type PartnerMcpAnswer } from '@duncit/utils';
import { MCP_DEMO_COPY_ID, type McpDemoCopy } from '../../lib/mcp-page';
import { el } from '../survey/dom';
import { createPlayer } from '../video-player/player';
import { askApi } from './api';
import type { AppVideo } from './queries';
import { loadCaptions } from './video-actions';

export type McpVideo = Pick<AppVideo, 'id' | 'title' | 'description' | 'language' | 'video_url' | 'audio_versions' | 'thumbnail_url' | 'duration_sec'> & { topic: string };

export const MCP_VIDEOS = partnerMcpVideosQuery('SiteMcpVideos', 'id title description language video_url audio_versions { language video_url } thumbnail_url duration_sec');

export async function fetchMcpVideos(url: string): Promise<McpVideo[]> {
  return partnerMcpVideos(await askApi<PartnerMcpAnswer<McpVideo>>(url, MCP_VIDEOS, { page_size: PARTNER_MCP_PAGE_SIZE }));
}

const part = (root: ParentNode, name: string): HTMLElement => root.querySelector<HTMLElement>(`[data-mcp-demo-${name}]`) as HTMLElement;

const ITEM =
  'flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left font-head text-sm font-bold text-ink transition hover:border-primary focus-visible:outline-3 focus-visible:outline-primary aria-[current=true]:border-primary aria-[current=true]:bg-lilac';

export async function bootMcpDemo(section: HTMLElement): Promise<void> {
  const url = section.dataset.graphqlUrl;
  if (!url) return;
  const videos = await fetchMcpVideos(url).catch((error: unknown) => {
    console.warn('MCP demo videos not loaded', error);
    return [];
  });
  const [first] = videos;
  if (!first) return;

  // Read here rather than through the app page's pageJson, so this page does not load the whole app page script.
  const copy = JSON.parse(document.getElementById(MCP_DEMO_COPY_ID)?.textContent ?? '') as McpDemoCopy;
  const player = createPlayer(part(section, 'player'), copy.player, { loadCaptions: (id) => loadCaptions(url, 'TUTORIAL', id) });
  const buttons = videos.map((video) => {
    const button = el('button', { class: ITEM, attrs: { type: 'button', 'data-video-id': video.id } }, [
      el('span', { text: video.title }),
      el('span', { class: 'shrink-0 text-ink-soft tabular-nums', text: formatTutorialDuration(video.duration_sec) }),
    ]);
    button.addEventListener('click', () => select(video, true));
    return button;
  });
  function select(video: McpVideo, autoplay: boolean): void {
    player.load({ id: video.id, src: video.video_url, poster: video.thumbnail_url, title: video.title, spoken: video });
    part(section, 'title').textContent = video.title;
    part(section, 'description').textContent = video.description;
    for (const button of buttons) button.setAttribute('aria-current', String(button.dataset.videoId === video.id));
    if (autoplay) player.play();
  }
  part(section, 'list').replaceChildren(...buttons.map((button) => el('li', {}, [button])));
  part(section, 'playlist').hidden = videos.length < 2;
  select(first, false);
  section.hidden = false;
}
