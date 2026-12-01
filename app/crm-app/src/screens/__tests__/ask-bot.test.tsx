import { Linking } from 'react-native';
import { act, fireEvent, screen, within } from '@testing-library/react-native';

import { CrmAppAskBotChatDocument, CrmAppAskBotsDocument } from '@/graphql/agent';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { AskBotScreen } from '../agent/AskBotScreen';
import { AskBotsScreen } from '../agent/AskBotsScreen';

/** More › Ask Bot: the bots on offer, and a conversation with one. */
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), setOptions: jest.fn() };
let mockParams: { bot: string } = { bot: 'navigation' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
}));

const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { bot: 'navigation' };
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('the list of bots', () => {
  const bots = (list: unknown[]) => request.mockResolvedValue({ askBots: list });
  const navigationBot = (over: Record<string, unknown> = {}) => ({
    key: 'navigation',
    is_available: true,
    unavailable_reason: null,
    ...over,
  });

  it('opens a bot, and leaves out one this app has no words for', async () => {
    bots([navigationBot(), navigationBot({ key: 'unheard-of' })]);
    renderWithTheme(<AskBotsScreen />);
    fireEvent.press(await screen.findByTestId('ask-bot-row-navigation', {}, WAIT));
    expect(mockNav.navigate).toHaveBeenCalledWith('AskBot', { bot: 'navigation' });
    expect(screen.queryByTestId('ask-bot-row-unheard-of')).toBeNull();
    expect(screen.getByText('Navigation Knowledge Bot')).toBeOnTheScreen();
    expect(request.mock.calls.map(([doc]) => doc)).toEqual([CrmAppAskBotsDocument]);
  });

  it.each([
    ['NOT_CONFIGURED', /needs to add the OpenAI key/],
    ['DISABLED', /turned this bot off/],
  ])(
    'lists a bot that cannot answer (%s) with the reason, and does not open it',
    async (reason, words) => {
      bots([navigationBot({ is_available: false, unavailable_reason: reason })]);
      renderWithTheme(<AskBotsScreen />);
      const row = await screen.findByTestId('ask-bot-row-navigation', {}, WAIT);
      expect(within(row).getByText(words)).toBeOnTheScreen();
      expect(within(row).getByText('Unavailable')).toBeOnTheScreen();
      fireEvent.press(row);
      expect(mockNav.navigate).not.toHaveBeenCalled();
    },
  );

  it('shows no list when the server offers none', async () => {
    bots([]);
    renderWithTheme(<AskBotsScreen />);
    expect(await screen.findByText(/Pick a bot to talk to/, {}, WAIT)).toBeOnTheScreen();
    expect(screen.queryByTestId('ask-bot-row-navigation')).toBeNull();
  });

  it('says when the bots could not be read, and tries again', async () => {
    request.mockRejectedValueOnce(new Error('offline'));
    renderWithTheme(<AskBotsScreen />);
    expect(
      await screen.findByText('Could not load the bots. Please try again.', {}, WAIT),
    ).toBeOnTheScreen();
    bots([navigationBot()]);
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('ask-bot-row-navigation', {}, WAIT)).toBeOnTheScreen();
  });
});

describe('a conversation', () => {
  const link = (over: Record<string, unknown> = {}) => ({
    surface_key: 'crm',
    surface_name: 'CRM',
    label: 'Venue Leads',
    path: '/venue-leads',
    url: 'https://crm.duncit.com/venue-leads',
    has_access: true,
    ...over,
  });
  const answer = (over: Record<string, unknown> = {}) =>
    request.mockResolvedValueOnce({
      askBotChat: { answer: 'Open **Venue Leads** in the CRM.', links: [], followups: [], ...over },
    });
  const ask = async (text: string) => {
    fireEvent.changeText(screen.getByTestId('ask-bot-composer'), text);
    await act(async () => fireEvent.press(screen.getByTestId('ask-bot-composer-send')));
  };

  it('is titled with the bot’s name, greets and offers questions to start from', () => {
    renderWithTheme(<AskBotScreen />);
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Navigation Knowledge Bot' });
    expect(screen.getByText(/Ask me where anything lives on Duncit/)).toBeOnTheScreen();
    expect(screen.getByTestId('ask-bot-starter-2')).toBeOnTheScreen();
  });

  it('answers in Markdown, then offers the newest answer’s follow-ups', async () => {
    answer({
      answer:
        '## Where\nOpen **Venue Leads**:\n\n- first\n- second\n\n1. one\n2. two\n\n[Help](https://duncit.com/help)',
      followups: ['And host leads?'],
    });
    renderWithTheme(<AskBotScreen />);
    await act(async () => fireEvent.press(screen.getByTestId('ask-bot-starter-0')));
    expect(request.mock.calls[0]).toEqual([
      CrmAppAskBotChatDocument,
      { input: { bot_key: 'navigation', message: 'Where do I approve a venue?', history: [] } },
      { timeoutMs: expect.any(Number) },
    ]);
    const thread = within(screen.getByTestId('ask-bot-thread'));
    expect(thread.getByText('Where')).toBeOnTheScreen();
    expect(thread.getByText('second')).toBeOnTheScreen();
    expect(thread.getByText('2.')).toBeOnTheScreen();
    expect(thread.queryByText(/\*\*/)).toBeNull();
    fireEvent.press(thread.getByText('Help'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://duncit.com/help');
    answer({ answer: 'In the same place.' });
    await act(async () => fireEvent.press(screen.getByTestId('ask-bot-followup-0')));
    expect(request.mock.calls[1][1].input.message).toBe('And host leads?');
    expect(request.mock.calls[1][1].input.history).toHaveLength(2);
    expect(request.mock.calls[1][1].input.history[1].role).toBe('BOT');
    expect(screen.queryByTestId('ask-bot-followup')).toBeNull();
  });

  it('opens a CRM page’s own screen in the app', async () => {
    answer({ links: [link()] });
    renderWithTheme(<AskBotScreen />);
    await ask('venue leads?');
    const row = screen.getByTestId('answer-link-crm/venue-leads');
    expect(row).toHaveTextContent(/CRM · \/venue-leads\. Opens in this app\./);
    fireEvent.press(row);
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadList', { kind: 'VENUE_LEAD' });
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('opens another console in the browser, naming it, and says when that fails', async () => {
    answer({
      links: [
        link({
          surface_key: 'tech',
          surface_name: 'Tech',
          label: 'Builds',
          path: '/builds',
          url: 'https://tech.duncit.com/builds',
        }),
      ],
    });
    renderWithTheme(<AskBotScreen />);
    await ask('builds?');
    const row = screen.getByTestId('answer-link-tech/builds');
    expect(row).toHaveTextContent(/Tech · \/builds\. Opens in your browser\./);
    await act(async () => fireEvent.press(row));
    expect(String((Linking.openURL as jest.Mock).mock.calls[0][0])).toMatch(
      /tech\.duncit\.com\/builds$/,
    );
    (Linking.openURL as jest.Mock).mockRejectedValueOnce(new Error('no browser'));
    await act(async () => fireEvent.press(row));
    expect(screen.getByTestId('answer-link-failed')).toBeOnTheScreen();
  });

  it('never links to a console the person cannot open, or to one with no address here', async () => {
    answer({
      links: [
        link({
          surface_key: 'hr',
          surface_name: 'HR',
          path: '/leave',
          has_access: false,
          url: 'https://hr.duncit.com/leave',
        }),
        link({ surface_key: 'app', surface_name: 'Duncit app', path: '/home', url: '' }),
      ],
    });
    renderWithTheme(<AskBotScreen />);
    await ask('leave?');
    const locked = screen.getByTestId('answer-link-hr/leave');
    expect(locked).toHaveTextContent(/You cannot open this console yet/);
    const local = screen.getByTestId('answer-link-app/home');
    expect(local).toHaveTextContent(/it has no local address/);
    fireEvent.press(locked);
    fireEvent.press(local);
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(mockNav.navigate).not.toHaveBeenCalled();
  });

  it('says when there was no answer, and starts over', async () => {
    request.mockRejectedValueOnce(new Error('offline'));
    renderWithTheme(<AskBotScreen />);
    await ask('where?');
    expect(screen.getByTestId('ask-bot-error')).toHaveTextContent(/Could not get an answer/);
    fireEvent.press(screen.getByTestId('ask-bot-error-close'));
    expect(screen.queryByTestId('ask-bot-error')).toBeNull();
    fireEvent.press(screen.getByTestId('chat-restart'));
    expect(screen.queryByText('where?')).toBeNull();
    expect(screen.getByTestId('ask-bot-starter')).toBeOnTheScreen();
  });

  it('says a bot it does not know is unavailable, instead of an empty chat', () => {
    mockParams = { bot: 'unheard-of' };
    renderWithTheme(<AskBotScreen />);
    expect(screen.getByText('Unavailable')).toBeOnTheScreen();
    expect(screen.queryByTestId('ask-bot-composer')).toBeNull();
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Ask Bot' });
  });
});
