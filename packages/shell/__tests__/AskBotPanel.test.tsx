/**
 * Ask Bot in a page — the Onboarding AI beside Onboarding › Onboarding Questions.
 *
 * It reads the same bot list as the apps drawer, so a bot the person may not
 * use, or one that cannot answer right now, says why instead of offering a
 * composer that would only fail. In a page the composer must not steal focus.
 */
import { describe, expect, it } from 'vitest';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';

import { AskBotPanel } from '../src/chrome/ask-bot/AskBotPanel';
import { useBotCopy } from '../src/chrome/ask-bot/bot-copy';
import { ASK_BOTS, ASK_BOT_CHAT } from '../src/chrome/ask-bot/queries';

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
};

const onboardingBot = (over: Record<string, unknown> = {}) => ({
  __typename: 'AskBot',
  key: 'onboarding',
  icon: 'quiz',
  is_available: true,
  unavailable_reason: null,
  ...over,
});

const botsMock = (result: MockedResponse['result'], extra: Partial<MockedResponse> = {}): MockedResponse =>
  ({ request: { query: ASK_BOTS }, result, maxUsageCount: Number.POSITIVE_INFINITY, ...extra }) as MockedResponse;

const chatMock: MockedResponse = {
  request: { query: ASK_BOT_CHAT, variables: () => true },
  result: {
    data: { askBotChat: { __typename: 'AskBotReply', answer: 'Ask about their seating capacity.', links: [], followups: [] } },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
} as MockedResponse;

const renderPanel = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <AskBotPanel botKey="onboarding" />
    </MockedProvider>
  );

describe('useBotCopy — the Onboarding AI', () => {
  it('names the Onboarding AI with its own greeting, starters and composer hint', () => {
    const { result } = renderHook(() => useBotCopy());
    const copy = result.current('onboarding');

    expect(copy?.name).toBe('Onboarding AI');
    expect(copy?.starters).toHaveLength(3);
    expect(copy?.placeholder).toBe('Ask an onboarding question…');
    expect(result.current('navigation')?.placeholder).toBe('Ask where something is…');
  });
});

describe('AskBotPanel', () => {
  it('shows a spinner, then the conversation, and does not take focus from the page', async () => {
    renderPanel([botsMock({ data: { askBots: [onboardingBot()] } }), chatMock]);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await settle();

    expect(screen.getByRole('region', { name: 'Onboarding AI' })).toBeInTheDocument();
    const composer = screen.getByTestId('ask-bot-composer');
    expect(composer).toHaveAttribute('placeholder', 'Ask an onboarding question…');
    expect(document.activeElement).not.toBe(composer);

    fireEvent.change(composer, { target: { value: 'What do I ask a cafe?' } });
    fireEvent.click(screen.getByTestId('ask-bot-send'));
    await settle();

    expect(screen.getByText('Ask about their seating capacity.')).toBeInTheDocument();
  });

  it('starts the conversation over', async () => {
    renderPanel([botsMock({ data: { askBots: [onboardingBot()] } }), chatMock]);
    await settle();
    fireEvent.click(screen.getByText('What should I ask a new venue on the first call?'));
    await settle();
    expect(screen.getByText('Ask about their seating capacity.')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('ask-bot-panel-restart'));

    expect(screen.queryByText('Ask about their seating capacity.')).not.toBeInTheDocument();
  });

  it('says the bot is switched off instead of offering a composer', async () => {
    renderPanel([botsMock({ data: { askBots: [onboardingBot({ is_available: false, unavailable_reason: 'DISABLED' })] } })]);
    await settle();

    expect(screen.getByTestId('ask-bot-panel-unavailable')).toHaveTextContent(/turned this bot off/);
    expect(screen.queryByTestId('ask-bot-composer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ask-bot-panel-restart')).not.toBeInTheDocument();
  });

  it('says the bots could not be loaded when the list fails or this bot is not offered to the person', async () => {
    const { unmount } = renderPanel([botsMock(undefined, { error: new Error('offline') })]);
    await settle();
    expect(screen.getByText('Could not load the bots. Please try again.')).toBeInTheDocument();
    unmount();

    renderPanel([botsMock({ data: { askBots: [] } })]);
    await settle();
    expect(screen.getByText('Could not load the bots. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Onboarding AI' })).toBeInTheDocument();
  });

  it('falls back to the Ask Bot title for a bot this console has no copy for', async () => {
    render(
      <MockedProvider mocks={[botsMock({ data: { askBots: [] } })]}>
        <AskBotPanel botKey="unknown" />
      </MockedProvider>
    );
    await settle();

    expect(screen.getByRole('region', { name: 'Ask Bot' })).toBeInTheDocument();
  });
});
