import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PartnerMcpConnectorView } from '@duncit/utils';
import { LocaleProvider } from '@duncit/app-settings';
import { SmokeRoute } from '../../../__tests__/smoke-providers';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import { MWEB_FALLBACK_FLAT } from '../../../i18n/fallback';
import McpPage from '..';

const connector = (over: Partial<PartnerMcpConnectorView> = {}) => ({
  __typename: 'PartnerMcpConnector',
  key: 'venue-studio',
  label: 'Venue Studio',
  url: 'https://mcp.example.test/venue-studio/mcp',
  tool_count: 12,
  accessible: true,
  locked_reason: null,
  ...over,
});

const mount = (answer: OpHandler) =>
  render(
    <SmokeRoute pattern="/mcp" concrete="/mcp" link={opLink({ MyPartnerMcpConnectors: answer }).link}>
      <LocaleProvider fallback={MWEB_FALLBACK_FLAT}>
        <McpPage />
      </LocaleProvider>
    </SmokeRoute>,
  );

describe('McpPage', () => {
  it('shows the connector of the studio the partner runs, with its address', async () => {
    mount(() => ({ myPartnerMcpConnectors: [connector()] }));
    expect(await screen.findByRole('heading', { name: 'Venue MCP' })).toBeInTheDocument();
    expect(screen.getByText('https://mcp.example.test/venue-studio/mcp')).toBeInTheDocument();
  });

  it('sends a venue on a smaller plan to Plans', async () => {
    mount(() => ({ myPartnerMcpConnectors: [connector({ accessible: false, locked_reason: 'PLAN' })] }));
    expect(await screen.findByText('Venue MCP comes with the AI Smart Plus plan.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/venues/plans');
  });

  it('reads the connectors again on Try again', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      if (calls === 1) throw new Error('Network down');
      return { myPartnerMcpConnectors: [connector()] };
    });
    expect(await screen.findByText("We couldn't load your MCP connections.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Venue MCP' })).toBeInTheDocument();
  });
});
