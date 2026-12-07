import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { AUTOMATION_FLOW, AUTOMATION_OPTIONS, SAVE_FLOW, WHATSAPP_BOT_NUMBERS } from '../src/queries';
import { answerQuery, mutationOf, queryOptions, resetApollo } from './hooks-mock';
import { EMAIL_KINDS, OPENWA_KINDS, OPTIONS, botNumber, en, flow } from './automation-fixtures';
import { load, mount, nameField } from './builder-harness';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('Automation builder — providers and bot settings', () => {
  it('asks for the options of the bot’s provider and first number', async () => {
    load({ provider: 'AISENSY', numbers: ['acc2', 'acc1'] });
    mount();
    await screen.findByTestId('automation-builder');
    expect(queryOptions.get(AUTOMATION_OPTIONS)?.variables).toEqual({ channel: 'WHATSAPP', provider: 'AISENSY', account_key: 'acc2' });
  });

  it('lets the host’s provider win over the flow’s, and asks for no number when the bot has none', async () => {
    load({ provider: 'AISENSY', numbers: [] });
    mount({ provider: 'OPENWA' });
    await screen.findByTestId('automation-builder');
    expect(queryOptions.get(AUTOMATION_OPTIONS)?.variables).toEqual({ channel: 'WHATSAPP', provider: 'OPENWA', account_key: null });
  });

  it('builds the palette from the kinds the server offers', async () => {
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow({ provider: 'OPENWA' }) } });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: { ...OPTIONS, node_kinds: [...OPENWA_KINDS, 'send_carousel'] } } });
    mount();
    await screen.findByTestId('automation-builder');
    expect(screen.getByTestId('automation-palette-send_media')).toBeInTheDocument();
    expect(screen.getByTestId('automation-palette-handover')).toBeInTheDocument();
    expect(screen.getByTestId('automation-palette-onboarding_action')).toBeInTheDocument();
    expect(screen.queryByTestId('automation-palette-send_whatsapp')).not.toBeInTheDocument();
    expect(screen.queryByTestId('automation-palette-send_carousel')).not.toBeInTheDocument();
  });

  it('gives an email flow no provider, no number and no bot settings', async () => {
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow({ channel: 'EMAIL', provider: null, numbers: [] }) } });
    answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: { ...OPTIONS, channel: 'EMAIL', node_kinds: EMAIL_KINDS } } });
    mount({ channel: 'EMAIL', provider: 'OPENWA' });
    await screen.findByTestId('automation-builder');
    expect(queryOptions.get(AUTOMATION_OPTIONS)?.variables).toEqual({ channel: 'EMAIL', provider: null, account_key: null });
    expect(queryOptions.get(WHATSAPP_BOT_NUMBERS)?.skip).toBe(true);
    expect(screen.queryByTestId('automation-bot-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('automation-palette-send_email')).toBeInTheDocument();
  });

  it('keeps the canvas up on the options it has while new ones load', async () => {
    answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow() } });
    answerQuery(AUTOMATION_OPTIONS, { loading: true, previousData: { automationOptions: OPTIONS } });
    mount();
    expect(await screen.findByTestId('automation-builder')).toBeInTheDocument();
    expect(screen.queryByTestId('loader')).not.toBeInTheDocument();
  });

  it('saves bot settings with the saved graph, leaving unsaved canvas work unsaved', async () => {
    load({ issues: [{ node_id: null, message: 'Switch the bot on for at least one number' }], numbers: [] });
    answerQuery(WHATSAPP_BOT_NUMBERS, { data: { whatsappBotNumbers: { provider: 'AISENSY', numbers: [botNumber()] } } });
    mutationOf(SAVE_FLOW).mockResolvedValue({ data: { saveAutomationFlow: flow({ numbers: ['acc1'], issues: [], status: 'DRAFT' }) } });
    mount();
    await screen.findByTestId('automation-builder');
    expect(screen.getByTestId('automation-issues')).toHaveTextContent(en('ai.automation.builder.issues', { count: 1 }));
    // Unsaved canvas work, and an unsaved name.
    fireEvent.click(screen.getByTestId('automation-palette-delay'));
    fireEvent.change(nameField(), { target: { value: 'Typed, not saved' } });

    fireEvent.click(screen.getByTestId('automation-bot-toggle'));
    const panel = await screen.findByTestId('automation-bot-panel');
    expect(within(panel).getByTestId('automation-bot-issues')).toHaveTextContent('Switch the bot on for at least one number');
    fireEvent.click(within(panel).getByRole('checkbox', { name: en('ai.automation.bot.numberLabel', { label: 'Sales line', phone: '919800000001' }) }));
    await waitFor(() => expect(within(panel).getByTestId('automation-bot-save')).toBeEnabled());
    fireEvent.click(within(panel).getByTestId('automation-bot-save'));

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.bot.saved')));
    const input = mutationOf(SAVE_FLOW).mock.calls[0][0]?.variables?.input as Record<string, unknown>;
    expect(input).toMatchObject({ id: 'F1', name: 'Welcome flow', numbers: ['acc1'], test_mode: false, test_numbers: [], takeover_hours: 4 });
    // The graph as last saved: two steps, not the delay just added.
    expect(input.nodes as unknown[]).toHaveLength(2);
    await waitFor(() => expect(screen.getByTestId('automation-issues')).toHaveTextContent(en('ai.automation.builder.noIssues')));
    expect(screen.getByText(en('ai.automation.builder.unsaved'))).toBeInTheDocument();
    expect(nameField()).toHaveValue('Typed, not saved');
    expect(screen.queryByTestId('automation-bot-issues')).not.toBeInTheDocument();
  });

  it('closes the bot settings back to the step inspector', async () => {
    load();
    mount();
    await screen.findByTestId('automation-builder');
    fireEvent.click(screen.getByTestId('automation-bot-toggle'));
    fireEvent.click(await screen.findByTestId('automation-bot-close'));
    expect(screen.queryByTestId('automation-bot-panel')).not.toBeInTheDocument();
    expect(screen.getByText(en('ai.automation.builder.inspectorEmpty'))).toBeInTheDocument();
  });
});
