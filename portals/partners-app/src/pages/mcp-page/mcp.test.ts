import { describe, expect, it } from 'vitest';
import { PARTNERS_FALLBACK } from '../../i18n';
import { heldConnectors, MCP_CONNECTOR_COPY, mcpServerName, mcpSnippets } from './mcp';
import type { PartnerMcpConnector } from './queries';

const URL = 'https://mcp.duncit.com/partners/venue-studio/mcp';

const connector = (over: Partial<PartnerMcpConnector>): PartnerMcpConnector => ({
  key: 'venue-studio',
  label: 'Venue Studio',
  url: URL,
  tool_count: 12,
  accessible: true,
  locked_reason: null,
  ...over,
});

describe('mcpSnippets', () => {
  it('offers the bare URL, the Claude Code command and a config block, in that order', () => {
    const snippets = mcpSnippets('venue-studio', URL);
    expect(snippets.map((snippet) => snippet.id)).toEqual(['url', 'claude-code', 'json']);
    expect(snippets[0]?.code).toBe(URL);
    expect(snippets[1]?.code).toBe(`claude mcp add --transport http duncit-venue-studio ${URL}`);
  });

  it('writes a config block an MCP client can parse, naming the server after the connector', () => {
    const json = mcpSnippets('host-studio', URL).find((snippet) => snippet.id === 'json');
    expect(JSON.parse(json?.code ?? '')).toEqual({ mcpServers: { 'duncit-host-studio': { type: 'http', url: URL } } });
  });

  it('labels every snippet with copy the portal ships', () => {
    for (const snippet of mcpSnippets('club-studio', URL)) {
      expect(PARTNERS_FALLBACK[snippet.labelKey]).toEqual(expect.any(String));
    }
  });
});

describe('mcpServerName', () => {
  it('prefixes the connector key with duncit-', () => {
    expect(mcpServerName('brand-studio')).toBe('duncit-brand-studio');
  });
});

describe('MCP_CONNECTOR_COPY', () => {
  it('covers the four partner connectors, each with four things it manages and three prompts', () => {
    expect(Object.keys(MCP_CONNECTOR_COPY).sort((a, b) => a.localeCompare(b))).toEqual([
      'brand-studio',
      'club-studio',
      'host-studio',
      'venue-studio',
    ]);
    for (const copy of Object.values(MCP_CONNECTOR_COPY)) {
      expect(copy.manageKeys).toHaveLength(4);
      expect(copy.promptKeys).toHaveLength(3);
    }
  });

  it('only names keys the portal ships English copy for', () => {
    for (const copy of Object.values(MCP_CONNECTOR_COPY)) {
      for (const key of [copy.titleKey, ...copy.manageKeys, ...copy.promptKeys]) {
        expect(PARTNERS_FALLBACK[key], key).toEqual(expect.any(String));
      }
    }
  });
});

describe('heldConnectors', () => {
  it('keeps the connectors of roles the partner holds, locked or not, and drops the rest', () => {
    const all = [
      connector({ key: 'venue-studio', accessible: false, locked_reason: 'PLAN' }),
      connector({ key: 'host-studio' }),
      connector({ key: 'club-studio', accessible: false, locked_reason: 'NO_ROLE' }),
      connector({ key: 'brand-studio', accessible: false, locked_reason: 'FLAG' }),
    ];
    expect(heldConnectors(all).map((item) => item.key)).toEqual(['venue-studio', 'host-studio', 'brand-studio']);
  });

  it('keeps nothing for somebody who holds no studio', () => {
    expect(heldConnectors([connector({ accessible: false, locked_reason: 'NO_ROLE' })])).toEqual([]);
  });
});
