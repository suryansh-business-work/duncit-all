import { heldMcpConnectors, mcpConnectorCopy, mcpSnippets, type PartnerMcpConnectorView } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface ConnectMock {
  connectors: PartnerMcpConnectorView[];
}

export const partnerMcpConnectDemos: PackageDemo[] = [
  defineDemo<ConnectMock>({
    id: 'partner-mcp-connect',
    title: 'partner-mcp-connect — add a studio to Claude or ChatGPT',
    note: 'Set locked_reason to NO_ROLE and the connector is not listed at all.',
    mock: {
      connectors: [
        { key: 'venue-studio', label: 'Venue Studio', url: 'https://mcp.example.com/venue-studio/mcp', tool_count: 12, accessible: true, locked_reason: null },
        { key: 'club-studio', label: 'Club Studio', url: 'https://mcp.example.com/club-studio/mcp', tool_count: 0, accessible: false, locked_reason: 'NO_ROLE' },
      ],
    },
    compute: ({ connectors }) => ({
      cards: heldMcpConnectors(connectors).map(({ key, url, label }) => ({
        title: mcpConnectorCopy(key)?.titleKey ?? label,
        snippets: mcpSnippets(key, url).map((snippet) => snippet.code),
      })),
    }),
  }),
];
