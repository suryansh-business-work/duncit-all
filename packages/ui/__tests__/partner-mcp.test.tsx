import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { PartnerMcpConnectorView } from '@duncit/utils';
import { PartnerMcpConnections } from '../src/index';

const connector = (over: Partial<PartnerMcpConnectorView> = {}): PartnerMcpConnectorView => ({
  key: 'venue-studio',
  label: 'Venue Studio',
  url: 'https://mcp.example.test/venue-studio/mcp',
  tool_count: 12,
  accessible: true,
  locked_reason: null,
  ...over,
});

const mount = (connectors: PartnerMcpConnectorView[] | undefined, failed = false) => {
  const onRetry = vi.fn();
  render(<PartnerMcpConnections connectors={connectors} failed={failed} onRetry={onRetry} plansAction={<a href="/plans">Plans</a>} />);
  return onRetry;
};

afterEach(cleanup);

describe('PartnerMcpConnections', () => {
  it('always says how a connection stays safe', () => {
    mount([]);
    const intro = screen.getByTestId('partner-mcp');
    // The three safety rules, and nothing else, are listed before any connector.
    expect(within(intro).getAllByRole('listitem')).toHaveLength(3);
  });

  it('holds the cards’ place until the connectors load', () => {
    mount(undefined);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers a retry when they could not be read', () => {
    const onRetry = mount(undefined, true);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('gives an open connector three ways to connect, each with Copy', () => {
    mount([connector()]);
    const card = screen.getByTestId('mcp-connector-venue-studio');
    expect(within(card).getByText('https://mcp.example.test/venue-studio/mcp')).toBeTruthy();
    expect(within(card).getAllByRole('button')).toHaveLength(3);
    expect(within(card).queryByRole('alert')).toBeNull();
  });

  it('shows the plans link only on the connector a plan locks', () => {
    mount([
      connector({ accessible: false, locked_reason: 'PLAN' }),
      connector({ key: 'brand-studio', accessible: false, locked_reason: 'FLAG' }),
      connector({ key: 'club-studio', accessible: false, locked_reason: 'NO_ROLE' }),
    ]);
    expect(within(screen.getByTestId('mcp-connector-venue-studio')).getByRole('link', { name: 'Plans' })).toBeTruthy();
    expect(within(screen.getByTestId('mcp-connector-brand-studio')).queryByRole('link')).toBeNull();
    // Not a club admin: no card at all.
    expect(screen.queryByTestId('mcp-connector-club-studio')).toBeNull();
  });

  it('names a connector it has no words for by the server’s label, without the lists', () => {
    mount([connector({ key: 'events-studio', label: 'Events Studio' })]);
    const card = screen.getByTestId('mcp-connector-events-studio');
    expect(within(card).getByRole('heading', { name: 'Events Studio' })).toBeTruthy();
    expect(within(card).queryByRole('list')).toBeNull();
  });
});
