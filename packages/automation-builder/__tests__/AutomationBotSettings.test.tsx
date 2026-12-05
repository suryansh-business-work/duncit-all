import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import BotSettingsPanel from '../src/bot/BotSettingsPanel';
import { SAVE_FLOW, WHATSAPP_BOT_NUMBERS } from '../src/queries';
import type { AutomationFlow, BotNumber, WhatsappBotProvider } from '../src/types';
import { renderWithProviders } from './testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from './hooks-mock';
import { botNumber, en, flow } from './automation-fixtures';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

const SUPPORT = botNumber({ key: 'acc2', label: 'Support line', phone: '919800000002', ready: false });

const listNumbers = (numbers: BotNumber[], provider: WhatsappBotProvider = 'OPENWA') =>
  answerQuery(WHATSAPP_BOT_NUMBERS, { data: { whatsappBotNumbers: { provider, numbers } } });

const mount = (over: Partial<AutomationFlow> = {}, provider: WhatsappBotProvider = 'OPENWA') => {
  const onSaved = vi.fn();
  renderWithProviders(<BotSettingsPanel flow={flow({ provider, ...over })} provider={provider} onSaved={onSaved} />);
  return { onSaved };
};

const checkbox = (number: BotNumber) =>
  screen.getByRole('checkbox', { name: en('ai.automation.bot.numberLabel', { label: number.label, phone: number.phone }) });

const save = async () => {
  await waitFor(() => expect(screen.getByTestId('automation-bot-save')).toBeEnabled());
  fireEvent.click(screen.getByTestId('automation-bot-save'));
};

const sentInput = () => mutationOf(SAVE_FLOW).mock.calls[0][0]?.variables?.input as Record<string, unknown>;

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('BotSettingsPanel — saving', () => {
  it('sends the saved graph with the settings, and hands the saved bot back', async () => {
    listNumbers([botNumber(), SUPPORT]);
    const saved = flow({ provider: 'OPENWA', numbers: ['acc1', 'acc2'], takeover_hours: 8 });
    mutationOf(SAVE_FLOW).mockResolvedValue({ data: { saveAutomationFlow: saved } });
    const { onSaved } = mount();

    expect(screen.getByText(en('ai.automation.bot.ready'))).toBeInTheDocument();
    expect(screen.getByText(en('ai.automation.bot.notReady'))).toBeInTheDocument();
    expect(checkbox(botNumber())).toBeChecked();
    fireEvent.click(checkbox(SUPPORT));
    fireEvent.change(screen.getByTestId('automation-bot-takeover'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('switch', { name: en('ai.automation.bot.testMode') }));
    fireEvent.change(await screen.findByTestId('automation-bot-test-numbers'), { target: { value: '919811111111\n\n +919822222222 ' } });
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.bot.saved'));
    expect(sentInput()).toEqual({
      id: 'F1',
      name: 'Welcome flow',
      description: 'Greets new people',
      channel: 'WHATSAPP',
      nodes: flow().nodes,
      edges: flow().edges,
      numbers: ['acc1', 'acc2'],
      test_mode: true,
      test_numbers: ['919811111111', '+919822222222'],
      takeover_hours: 8,
    });
  });

  it('switches a number off', async () => {
    listNumbers([botNumber(), SUPPORT]);
    mount({ numbers: ['acc1', 'acc2'] });
    fireEvent.click(checkbox(botNumber()));
    await save();
    await waitFor(() => expect(sentInput()).toMatchObject({ numbers: ['acc2'] }));
  });

  it('says so when the server refuses, or answers without the bot', async () => {
    listNumbers([botNumber()]);
    mutationOf(SAVE_FLOW).mockRejectedValueOnce(new Error('Number not linked'));
    const { onSaved } = mount();
    await save();
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Number not linked'));

    mutationOf(SAVE_FLOW).mockResolvedValueOnce({ data: {} });
    await save();
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('ai.automation.bot.saveFailed')));
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows Saving… and stays off while the save is out', () => {
    listNumbers([botNumber()]);
    setMutationBusy(SAVE_FLOW, true);
    mount();
    expect(screen.getByTestId('automation-bot-save')).toBeDisabled();
    expect(screen.getByTestId('automation-bot-save')).toHaveTextContent(en('ai.automation.builder.saving'));
  });
});

describe('BotSettingsPanel — checks', () => {
  it('names a test number that is not a WhatsApp number, and keeps it in sight with test mode off', async () => {
    listNumbers([botNumber()]);
    mount({ test_mode: true });
    fireEvent.change(screen.getByTestId('automation-bot-test-numbers'), { target: { value: '919811111111\nabc' } });
    expect(await screen.findByText(en('ai.automation.bot.testNumberInvalid', { number: 'abc' }))).toBeInTheDocument();
    expect(screen.getByTestId('automation-bot-save')).toBeDisabled();

    fireEvent.click(screen.getByRole('switch', { name: en('ai.automation.bot.testMode') }));
    expect(screen.getByTestId('automation-bot-test-numbers')).toBeInTheDocument();
  });

  it('takes at most twenty test numbers', async () => {
    listNumbers([botNumber()]);
    mount({ test_mode: true });
    const many = Array.from({ length: 21 }, (_value, index) => `9198000000${String(index).padStart(2, '0')}`).join('\n');
    fireEvent.change(screen.getByTestId('automation-bot-test-numbers'), { target: { value: many } });
    expect(await screen.findByText(en('ai.automation.bot.testNumbersMax', { max: 20 }))).toBeInTheDocument();
  });

  it('keeps the quiet time a whole number from 0 to 168', async () => {
    listNumbers([botNumber()]);
    mount();
    fireEvent.change(screen.getByTestId('automation-bot-takeover'), { target: { value: '200' } });
    expect(await screen.findByText(en('ai.automation.bot.takeoverInvalid', { max: 168 }))).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('automation-bot-takeover'), { target: { value: '0' } });
    await waitFor(() => expect(screen.queryByText(en('ai.automation.bot.takeoverInvalid', { max: 168 }))).not.toBeInTheDocument());
  });

  it('switches on at most twenty numbers', async () => {
    const twentyOne = Array.from({ length: 21 }, (_value, index) => botNumber({ key: `n${index}`, label: `Line ${index}` }));
    listNumbers(twentyOne);
    mount({ numbers: twentyOne.slice(0, 20).map((number) => number.key) });
    fireEvent.click(checkbox(twentyOne[20]));
    expect(await screen.findByText(en('ai.automation.bot.numbersMax', { max: 20 }))).toBeInTheDocument();
    expect(screen.getByTestId('automation-bot-save')).toBeDisabled();
  });
});

describe('BotSettingsPanel — what it shows', () => {
  it('has no quiet time for an AiSensy bot, and lists only the bot-wide issues', () => {
    listNumbers([botNumber()], 'AISENSY');
    mount(
      {
        issues: [
          { node_id: null, message: 'Add a test number, or turn test mode off' },
          { node_id: 'n1', message: 'Pick a campaign' },
        ],
      },
      'AISENSY'
    );
    expect(screen.queryByTestId('automation-bot-takeover')).not.toBeInTheDocument();
    const issues = screen.getByTestId('automation-bot-issues');
    expect(issues).toHaveTextContent('Add a test number, or turn test mode off');
    expect(issues).not.toHaveTextContent('Pick a campaign');
    expect(queryOptions.get(WHATSAPP_BOT_NUMBERS)?.variables).toEqual({ provider: 'AISENSY' });
  });

  it('keeps a saved number the provider no longer lists, so it can be switched off', () => {
    listNumbers([botNumber()]);
    mount({ numbers: ['acc1', 'gone'] });
    const gone = screen.getByRole('checkbox', { name: 'gone' });
    expect(gone).toBeChecked();
  });

  it('says when no number is linked yet, and waits for the numbers before drawing the form', () => {
    listNumbers([]);
    const { unmount } = renderWithProviders(<BotSettingsPanel flow={flow({ numbers: [] })} provider="OPENWA" />);
    expect(screen.getByText(en('ai.automation.bot.noNumbers'))).toBeInTheDocument();
    expect(screen.queryByTestId('automation-bot-close')).not.toBeInTheDocument();
    unmount();

    answerQuery(WHATSAPP_BOT_NUMBERS, { loading: true });
    renderWithProviders(<BotSettingsPanel flow={flow({ numbers: [] })} provider="OPENWA" />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    expect(screen.queryByTestId('automation-bot-form')).not.toBeInTheDocument();
  });

  it('shows the numbers query failing', () => {
    answerQuery(WHATSAPP_BOT_NUMBERS, { error: new Error('Gateway down') });
    renderWithProviders(<BotSettingsPanel flow={flow()} provider="OPENWA" />);
    expect(screen.getByText(/Gateway down/)).toBeInTheDocument();
    expect(screen.queryByTestId('automation-bot-form')).not.toBeInTheDocument();
  });
});
