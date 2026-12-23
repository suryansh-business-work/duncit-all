// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy, video } from '../../../lib/__tests__/apps-fixtures';
import { MCP_DEMO_COPY_ID } from '../../../lib/mcp-page';
import { bootMcpDemo, type McpVideo } from '../mcp-demo';
import { Refusal, settle, stubApi } from './harness';

const URL = 'https://api.test/graphql';
const mcpVideo = (over: Partial<McpVideo> = {}): McpVideo => ({ ...video(), topic: 'partners-mcp', ...over });
const connect = mcpVideo({ id: 'connect', title: 'Connect the Partners MCP', description: 'Add the connector and sign in.', video_url: 'https://cdn.test/connect.mp4', thumbnail_url: 'https://cdn.test/connect.jpg', duration_sec: 104 });
const prompts = mcpVideo({ id: 'prompts', title: 'First prompts for hosts', description: 'Ask about your pods.', video_url: 'https://cdn.test/prompts.mp4', thumbnail_url: 'https://cdn.test/prompts.jpg', duration_sec: 65 });
const slots = mcpVideo({ id: 'slots', title: 'Accept a slot', topic: 'venue-slots' });

let warn: ReturnType<typeof vi.spyOn>;
let play: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function mount({ url = URL, words = true }: { url?: string | null; words?: boolean } = {}): HTMLElement {
  const address = url === null ? '' : `data-graphql-url="${url}"`;
  const script = words ? `<script type="application/json" id="${MCP_DEMO_COPY_ID}">${JSON.stringify({ player: copy.player, playlist: 'Playlist' })}</script>` : '';
  document.body.innerHTML = `<div id="demo" data-mcp-demo hidden ${address}><div data-mcp-demo-player></div><h3 data-mcp-demo-title></h3><p data-mcp-demo-description></p><nav data-mcp-demo-playlist hidden><ol data-mcp-demo-list></ol></nav></div>${script}`;
  return document.getElementById('demo') as HTMLElement;
}
const answer = (lists: Record<string, McpVideo[] | null>) => ({
  SiteMcpVideos: Object.fromEntries(Object.entries(lists).map(([app, rows]) => [app, rows && { rows }])),
  SiteVideoCaptions: { videoCaptions: [] },
});
const pick = (root: ParentNode, name: string) => root.querySelector(`[data-mcp-demo-${name}]`) as HTMLElement;
const items = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('[data-mcp-demo-list] button')];

describe('bootMcpDemo', () => {
  it('asks every studio app in one request and shows only the connecting videos, each once, first one ready', async () => {
    const api = stubApi(answer({ venue: [slots, connect], host: [connect, prompts], club: null, brand: [] }));
    const section = mount();

    await bootMcpDemo(section);
    await settle();

    expect(api.ops().filter((op) => op === 'SiteMcpVideos')).toHaveLength(1);
    expect(api.sent[0].variables).toEqual({ page_size: 50 });
    expect(section.hidden).toBe(false);
    expect(items(section).map((item) => item.dataset.videoId)).toEqual(['connect', 'prompts']);
    expect(items(section).map((item) => item.textContent)).toEqual(['Connect the Partners MCP1:44', 'First prompts for hosts1:05']);
    expect(pick(section, 'playlist').hidden).toBe(false);
    expect(items(section).map((item) => item.getAttribute('aria-current'))).toEqual(['true', 'false']);
    const player = section.querySelector('video') as HTMLVideoElement;
    expect(player.getAttribute('src')).toBe('https://cdn.test/connect.mp4');
    expect(player.poster).toBe('https://cdn.test/connect.jpg');
    expect(pick(section, 'title').textContent).toBe('Connect the Partners MCP');
    expect(pick(section, 'description').textContent).toBe('Add the connector and sign in.');
    expect(section.querySelector('[role="region"]')?.getAttribute('aria-label')).toContain('Connect the Partners MCP');
    expect(api.sent.find((call) => call.op === 'SiteVideoCaptions')?.variables).toEqual({ owner_kind: 'TUTORIAL', owner_id: 'connect' });
    expect(play).not.toHaveBeenCalled();
  });

  it('plays another video from the list, with its own details and subtitles', async () => {
    const api = stubApi(answer({ venue: [connect], host: [prompts] }));
    const section = mount();
    await bootMcpDemo(section);

    items(section)[1].click();
    await settle();

    expect((section.querySelector('video') as HTMLVideoElement).getAttribute('src')).toBe('https://cdn.test/prompts.mp4');
    expect(pick(section, 'title').textContent).toBe('First prompts for hosts');
    expect(pick(section, 'description').textContent).toBe('Ask about your pods.');
    expect(items(section).map((item) => item.getAttribute('aria-current'))).toEqual(['false', 'true']);
    expect(play).toHaveBeenCalledTimes(1);
    expect(api.sent.filter((call) => call.op === 'SiteVideoCaptions').map((call) => call.variables.owner_id)).toEqual(['connect', 'prompts']);
  });

  it('shows one video without a list to pick from', async () => {
    stubApi(answer({ brand: [connect] }));
    const section = mount();

    await bootMcpDemo(section);

    expect(section.hidden).toBe(false);
    expect(pick(section, 'playlist').hidden).toBe(true);
    expect(items(section)).toHaveLength(1);
  });

  it('stays hidden, with no player, when no connecting video is published', async () => {
    stubApi(answer({ venue: [slots], host: [] }));
    const section = mount();

    await bootMcpDemo(section);

    expect(section.hidden).toBe(true);
    expect(section.querySelector('video')).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('stays hidden and says why in the console when the API refuses', async () => {
    stubApi({ SiteMcpVideos: new Refusal('Learnings are off') });
    const section = mount();

    await bootMcpDemo(section);

    expect(section.hidden).toBe(true);
    expect(section.querySelector('video')).toBeNull();
    expect(warn).toHaveBeenCalledWith('MCP demo videos not loaded', expect.objectContaining({ message: 'Learnings are off' }));
  });

  it('asks nothing and stays hidden when the page has no API address', async () => {
    const api = stubApi(answer({ venue: [connect] }));
    const section = mount({ url: null });

    await bootMcpDemo(section);

    expect(api.fetchMock).not.toHaveBeenCalled();
    expect(section.hidden).toBe(true);
  });

  it('fails loudly, showing nothing, when the page left out the player’s words', async () => {
    stubApi(answer({ venue: [connect] }));
    const section = mount({ words: false });

    await expect(bootMcpDemo(section)).rejects.toThrow(SyntaxError);
    expect(section.hidden).toBe(true);
  });
});
