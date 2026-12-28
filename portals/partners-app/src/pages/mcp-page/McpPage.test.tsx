import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import McpPage from '.';
import type { PartnerMcpConnectorView } from '@duncit/utils';
import { partnerUser, renderWithProviders } from '../../__tests__/render';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer } from '../../__tests__/groupC-link';

const HOST_URL = 'https://mcp.duncit.com/partners/host-studio/mcp';

const connector = (over: Partial<PartnerMcpConnectorView>) => ({
  __typename: 'PartnerMcpConnector',
  key: 'host-studio',
  label: 'Host Studio',
  url: HOST_URL,
  tool_count: 18,
  accessible: true,
  locked_reason: null,
  ...over,
});

const answer = (connectors: ReturnType<typeof connector>[]) => ({ myPartnerMcpConnectors: connectors });

const mount = (connectors: ScriptedAnswer) =>
  renderWithProviders(<McpPage />, { user: partnerUser({ roles: ['USER', 'HOST'] }), link: scriptedLink({ MyPartnerMcpConnectors: connectors }) });

const card = (key: string) => screen.getByTestId(`mcp-connector-${key}`);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('McpPage', () => {
  it('says what MCP is and how it stays safe, whatever the partner holds', async () => {
    mount(answer([]));

    expect(screen.getByRole('heading', { name: 'What is MCP?' })).toBeTruthy();
    expect(screen.getByText('It asks you first before anything that moves money or deletes something.')).toBeTruthy();
    expect(screen.getByText('You can disconnect it any time from mcp.duncit.com.')).toBeTruthy();
    expect(await screen.findByText('MCP opens up once you run a studio on Duncit.')).toBeTruthy();
  });

  it('holds the cards’ place while the connectors load', () => {
    mount(STAY_PENDING);

    expect(screen.getByRole('status', { name: 'Loading your MCP connections' })).toBeTruthy();
  });

  it('offers a retry when the connectors fail to load', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : answer([connector({})]);
    });

    expect(await screen.findByText("We couldn't load your MCP connections.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Host MCP' })).toBeTruthy();
  });

  it('shows a card only for the studios the partner runs', async () => {
    mount(answer([connector({}), connector({ key: 'club-studio', label: 'Club Studio', accessible: false, locked_reason: 'NO_ROLE' })]));

    expect(await screen.findByRole('heading', { name: 'Host MCP' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Club Admin MCP' })).toBeNull();
  });

  it('gives an open connector its URL, the Claude Code command and the config block, each with a Copy button', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount(answer([connector({})]));
    await screen.findByRole('heading', { name: 'Host MCP' });
    const host = card('host-studio');

    expect(within(host).getByText('18 tools')).toBeTruthy();
    expect(within(host).getByText(HOST_URL)).toBeTruthy();
    expect(within(host).getByText(`claude mcp add --transport http duncit-host-studio ${HOST_URL}`)).toBeTruthy();
    expect(within(host).getByText(/"duncit-host-studio"/)).toBeTruthy();

    fireEvent.click(within(host).getByRole('button', { name: 'Copy: Claude Code' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`claude mcp add --transport http duncit-host-studio ${HOST_URL}`));
  });

  it('lists what each connector manages and three things to ask it', async () => {
    mount(answer([connector({})]));
    await screen.findByRole('heading', { name: 'Host MCP' });
    const host = card('host-studio');

    expect(within(host).getByRole('heading', { name: 'What you can manage' })).toBeTruthy();
    expect(within(host).getByText('Your pods, including drafts')).toBeTruthy();
    expect(within(host).getByRole('heading', { name: 'Try asking' })).toBeTruthy();
    expect(within(host).getByText('Draft a pottery workshop for Saturday at 5 pm.')).toBeTruthy();
  });

  it('locks the Venue connector behind its plan, with a link to the plans on duncit.com', async () => {
    mount(answer([connector({ key: 'venue-studio', label: 'Venue Studio', accessible: false, locked_reason: 'PLAN' })]));
    await screen.findByRole('heading', { name: 'Venue MCP' });
    const venue = card('venue-studio');

    expect(within(venue).getByText('Venue MCP comes with the AI Smart Plus plan.')).toBeTruthy();
    expect(within(venue).getByRole('link', { name: 'See plans' }).getAttribute('href')).toMatch(/\/solutions\/plans$/);
    expect(within(venue).queryByRole('button', { name: /^Copy/ })).toBeNull();
  });

  it('says a connector that is not switched on yet is coming soon', async () => {
    mount(answer([connector({ key: 'brand-studio', label: 'Brand Studio', accessible: false, locked_reason: 'FLAG' })]));
    await screen.findByRole('heading', { name: 'Brand MCP' });

    expect(within(card('brand-studio')).getByText('Coming soon. We will switch it on for you shortly.')).toBeTruthy();
    expect(within(card('brand-studio')).queryByRole('link', { name: 'See plans' })).toBeNull();
  });

  it('names a connector this page has no words for by the server’s label, without the lists', async () => {
    mount(answer([connector({ key: 'events-studio', label: 'Events Studio' })]));

    expect(await screen.findByRole('heading', { name: 'Events Studio' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'What you can manage' })).toBeNull();
  });
});
