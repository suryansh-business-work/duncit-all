import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { logs } from '@duncit/logs';
import type { PartnerMcpConnectorView } from '@duncit/utils';

import { McpScreen } from '@/screens/McpScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@/components/AppHeader', () => {
  const { View } = jest.requireActual('react-native');
  return { AppHeader: () => <View testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockCopy = Clipboard.setStringAsync as jest.Mock;

const URL = 'https://mcp.example.test/venue-studio/mcp';
const connector = (over: Partial<PartnerMcpConnectorView> = {}): PartnerMcpConnectorView => ({
  key: 'venue-studio',
  label: 'Venue Studio',
  url: URL,
  tool_count: 12,
  accessible: true,
  locked_reason: null,
  ...over,
});
const answer = (...connectors: PartnerMcpConnectorView[]) =>
  mockRequest.mockResolvedValueOnce({ myPartnerMcpConnectors: connectors });

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockCopy.mockResolvedValue(true);
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('McpScreen', () => {
  it('says what MCP is and gives an open connector its address, words and prompts', async () => {
    answer(connector());
    renderWithProviders(<McpScreen />);
    expect(screen.getByText('What is MCP?')).toBeOnTheScreen();
    expect(screen.getByTestId('mcp-loading')).toBeOnTheScreen();
    const card = within(await screen.findByTestId('mcp-connector-venue-studio'));
    expect(card.getByText('Venue MCP')).toBeOnTheScreen();
    expect(card.getByText('12 tools')).toBeOnTheScreen();
    expect(card.getByText(URL)).toBeOnTheScreen();
    expect(card.getByText(/Food menu, orders and coupons/)).toBeOnTheScreen();
    expect(card.getByText(/How much did my venue earn last month/)).toBeOnTheScreen();
    expect(card.queryByTestId('mcp-connector-venue-studio-plans')).toBeNull();
  });

  it('copies an address and says so', async () => {
    answer(connector());
    renderWithProviders(<McpScreen />);
    fireEvent.press(await screen.findByTestId('mcp-connector-venue-studio-url-copy'));
    expect(await screen.findByText('Copied')).toBeOnTheScreen();
    expect(mockCopy).toHaveBeenCalledWith(URL);
  });

  it('says when the phone refused the copy', async () => {
    mockCopy.mockRejectedValue(new Error('denied'));
    answer(connector());
    renderWithProviders(<McpScreen />);
    fireEvent.press(await screen.findByTestId('mcp-connector-venue-studio-url-copy'));
    expect(await screen.findByText(/Couldn't copy/)).toBeOnTheScreen();
    expect(warn).toHaveBeenCalledWith('partnerMcp', 'copy', { error: expect.any(Error) });
  });

  it('sends a venue on a smaller plan to Plans, and hides studios the partner does not run', async () => {
    answer(
      connector({ accessible: false, locked_reason: 'PLAN' }),
      connector({ key: 'club-studio', accessible: false, locked_reason: 'NO_ROLE' }),
      connector({
        key: 'events-studio',
        label: 'Events Studio',
        accessible: false,
        locked_reason: 'FLAG',
      }),
    );
    renderWithProviders(<McpScreen />);
    expect(await screen.findByTestId('mcp-connector-venue-studio-locked')).toHaveTextContent(
      'Venue MCP comes with the AI Smart Plus plan.',
    );
    expect(screen.queryByText(URL)).toBeNull();
    fireEvent.press(screen.getByTestId('mcp-connector-venue-studio-plans'));
    expect(mockNavigate).toHaveBeenCalledWith('VenuePlans');
    expect(screen.queryByTestId('mcp-connector-club-studio')).toBeNull();
    // One this app has no words for: the server's name, and no lists.
    const events = within(screen.getByTestId('mcp-connector-events-studio'));
    expect(events.getByText('Events Studio')).toBeOnTheScreen();
    expect(events.getByText(/Coming soon/)).toBeOnTheScreen();
    expect(events.queryByText('Try asking')).toBeNull();
  });

  it('says when the partner runs no studio', async () => {
    answer();
    renderWithProviders(<McpScreen />);
    expect(await screen.findByTestId('mcp-empty')).toBeOnTheScreen();
  });

  it('offers a retry when the connectors could not be read', async () => {
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<McpScreen />);
    await screen.findByTestId('mcp-error');
    answer(connector());
    fireEvent.press(screen.getByTestId('mcp-retry'));
    await waitFor(() => expect(screen.getByTestId('mcp-connector-venue-studio')).toBeOnTheScreen());
    expect(warn).toHaveBeenCalledWith('partnerMcp', 'load', { error: expect.any(Error) });
  });
});
