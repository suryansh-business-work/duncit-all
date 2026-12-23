import { describe, expect, it } from 'vitest';
import { PARTNER_MCP_APPS, PARTNER_MCP_APP_PATH, PARTNER_MCP_PAGE_PATH, PARTNER_MCP_PAGE_SIZE, PARTNER_MCP_TOPIC, partnerMcpVideos, partnerMcpVideosQuery } from '../src/partner-mcp';

const row = (id: string, topic = PARTNER_MCP_TOPIC) => ({ id, topic });

describe('partnerMcpVideosQuery', () => {
  it('asks every studio app for its Learnings in one request, with the fields asked for and the topic', () => {
    const query = partnerMcpVideosQuery('SiteMcpVideos', 'id title');

    expect(query.startsWith('query SiteMcpVideos($page_size: Int) {')).toBe(true);
    for (const app of PARTNER_MCP_APPS) {
      expect(query).toContain(`${app}: publicAppVideos(app_id: "${app}", page: 1, page_size: $page_size) { rows { id title topic } }`);
    }
    expect(query.match(/publicAppVideos/g)).toHaveLength(4);
  });
});

describe('partnerMcpVideos', () => {
  it('keeps only the videos on connecting a partner MCP, in the apps’ order and then each list’s', () => {
    const answer = {
      host: { rows: [row('h1'), row('h-pods', 'hosting-pods')] },
      venue: { rows: [row('v-slots', 'venue-slots'), row('v1'), row('v2')] },
      brand: { rows: [row('b1')] },
    };

    expect(partnerMcpVideos(answer).map((video) => video.id)).toEqual(['v1', 'v2', 'h1', 'b1']);
  });

  it('shows a video listed under several apps once, where it first appears', () => {
    const answer = { venue: { rows: [row('shared'), row('v1')] }, host: { rows: [row('h1'), row('shared')] }, club: { rows: [row('shared')] } };

    expect(partnerMcpVideos(answer).map((video) => video.id)).toEqual(['shared', 'v1', 'h1']);
  });

  it('gives nothing when the API gave nothing, and skips an app whose list is missing', () => {
    expect(partnerMcpVideos(null)).toEqual([]);
    expect(partnerMcpVideos(undefined)).toEqual([]);
    expect(partnerMcpVideos({ venue: null, host: { rows: [] } })).toEqual([]);
    expect(partnerMcpVideos({ club: null, brand: { rows: [row('b1')] } }).map((video) => video.id)).toEqual(['b1']);
  });

  it('matches the topic exactly', () => {
    expect(partnerMcpVideos({ venue: { rows: [row('a', 'Partners-MCP'), row('b', 'partners-mcp-old'), row('c', '')] } })).toEqual([]);
  });
});

describe('the partner MCP constants', () => {
  it('names the Partners app page, the duncit.com page, the Learnings topic and the four studios', () => {
    expect(PARTNER_MCP_APP_PATH).toBe('/mcp');
    expect(PARTNER_MCP_PAGE_PATH).toBe('/solutions/mcp');
    expect(PARTNER_MCP_TOPIC).toBe('partners-mcp');
    expect([...PARTNER_MCP_APPS]).toEqual(['venue', 'host', 'club', 'brand']);
    expect(PARTNER_MCP_PAGE_SIZE).toBe(50);
  });
});
