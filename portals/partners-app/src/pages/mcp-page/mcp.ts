import type { PartnerMcpConnector } from './queries';

/** One copy-ready way to add a connector to an AI assistant. */
export interface McpSnippet {
  id: 'url' | 'claude-code' | 'json';
  /** Names the assistant it is for (a translation key). */
  labelKey: string;
  code: string;
}

/** The name an assistant lists the connector under: `duncit-venue-studio`. */
export const mcpServerName = (key: string) => `duncit-${key}`;

/**
 * The ways to connect one connector: its bare URL (Claude and ChatGPT take it
 * as a custom connector), the Claude Code command, and an `mcpServers` config
 * block for any client that reads one.
 */
export function mcpSnippets(key: string, url: string): McpSnippet[] {
  const name = mcpServerName(key);
  return [
    { id: 'url', labelKey: 'partners.mcp.snippetChat', code: url },
    { id: 'claude-code', labelKey: 'partners.mcp.snippetClaudeCode', code: `claude mcp add --transport http ${name} ${url}` },
    { id: 'json', labelKey: 'partners.mcp.snippetJson', code: JSON.stringify({ mcpServers: { [name]: { type: 'http', url } } }, null, 2) },
  ];
}

/** A connector card's words: its name, what it manages and what to ask it. Every entry is a translation key. */
export interface McpConnectorCopy {
  titleKey: string;
  manageKeys: readonly string[];
  promptKeys: readonly string[];
}

/**
 * Each partner connector's card copy, by its key. Written out per connector so
 * every key stays a literal (verify-translation-keys greps for them).
 */
export const MCP_CONNECTOR_COPY: Readonly<Record<string, McpConnectorCopy>> = {
  'venue-studio': {
    titleKey: 'partners.mcp.venue.title',
    manageKeys: ['partners.mcp.venue.manageVenues', 'partners.mcp.venue.manageRequests', 'partners.mcp.venue.managePods', 'partners.mcp.venue.manageFood'],
    promptKeys: ['partners.mcp.venue.promptRequests', 'partners.mcp.venue.promptPods', 'partners.mcp.venue.promptEarnings'],
  },
  'host-studio': {
    titleKey: 'partners.mcp.host.title',
    manageKeys: ['partners.mcp.host.managePods', 'partners.mcp.host.manageRequests', 'partners.mcp.host.manageProfile', 'partners.mcp.host.manageEarnings'],
    promptKeys: ['partners.mcp.host.promptDraft', 'partners.mcp.host.promptSeats', 'partners.mcp.host.promptEarnings'],
  },
  'club-studio': {
    titleKey: 'partners.mcp.club.title',
    manageKeys: ['partners.mcp.club.manageClubs', 'partners.mcp.club.managePods', 'partners.mcp.club.manageHosts', 'partners.mcp.club.manageRequests'],
    promptKeys: ['partners.mcp.club.promptPods', 'partners.mcp.club.promptRequests', 'partners.mcp.club.promptJoins'],
  },
  'brand-studio': {
    titleKey: 'partners.mcp.brand.title',
    manageKeys: ['partners.mcp.brand.manageBrands', 'partners.mcp.brand.manageProducts', 'partners.mcp.brand.manageOrders', 'partners.mcp.brand.manageWarehouses'],
    promptKeys: ['partners.mcp.brand.promptOrders', 'partners.mcp.brand.promptStock', 'partners.mcp.brand.promptReturns'],
  },
};

/** The connectors to show: the ones for roles the partner holds (locked or not). */
export const heldConnectors = (connectors: readonly PartnerMcpConnector[]) =>
  connectors.filter((connector) => connector.locked_reason !== 'NO_ROLE');
