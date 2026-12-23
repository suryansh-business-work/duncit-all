/**
 * The partner MCP connectors (Venue Studio, Host Studio, Club Admin Studio and
 * Brand Studio) as the websites show them: the Partners app page where a
 * partner copies their connector address, and the Learnings that show how to
 * connect Claude or ChatGPT. duncit.com/solutions/mcp and partners.duncit.com/mcp
 * both read this, so the two pages pick the same videos. Framework-free.
 */

/** The Partners app page that gives each partner their connector address. */
export const PARTNER_MCP_APP_PATH = '/mcp';

/** The full page on duncit.com; partners.duncit.com/mcp is the short one and links here. */
export const PARTNER_MCP_PAGE_PATH = '/solutions/mcp';

/** The Learnings topic of the videos on connecting a partner MCP. */
export const PARTNER_MCP_TOPIC = 'partners-mcp';

/** The studio apps whose Learnings list those videos, in the order the pages show the roles. */
export const PARTNER_MCP_APPS = ['venue', 'host', 'club', 'brand'] as const;
export type PartnerMcpApp = (typeof PARTNER_MCP_APPS)[number];

/** Rows asked of each app's list: the most `publicAppVideos` gives in one page. */
export const PARTNER_MCP_PAGE_SIZE = 50;

/** What {@link partnerMcpVideosQuery} answers: each app's list under its own id; null or missing when it gave none. */
export type PartnerMcpAnswer<T> = Partial<Record<PartnerMcpApp, { rows: readonly T[] } | null>>;

/**
 * One request for every studio app's published Learnings (`publicAppVideos`,
 * one alias per app), each row with `fields` and its topic. Takes `$page_size`.
 */
export function partnerMcpVideosQuery(operation: string, fields: string): string {
  const lists = PARTNER_MCP_APPS.map((app) => `  ${app}: publicAppVideos(app_id: "${app}", page: 1, page_size: $page_size) { rows { ${fields} topic } }`);
  const head = ['query', operation].join(' ');
  return [head + '($page_size: Int) {', ...lists, '}'].join('\n');
}

/**
 * The videos on connecting a partner MCP, each once (a video listed under
 * several apps keeps its first place), in the apps' order and then each list's
 * curated order. Empty when the API gave nothing.
 */
export function partnerMcpVideos<T extends { id: string; topic: string }>(answer: Readonly<PartnerMcpAnswer<T>> | null | undefined): T[] {
  const seen = new Set<string>();
  return PARTNER_MCP_APPS.flatMap((app) => answer?.[app]?.rows ?? []).filter((video) => {
    if (video.topic !== PARTNER_MCP_TOPIC || seen.has(video.id)) return false;
    seen.add(video.id);
    return true;
  });
}
