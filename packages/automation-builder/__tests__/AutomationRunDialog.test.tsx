import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import { useBotNumbers, useFlowNumbers } from '../src/bot/useBotNumbers';
import AutomationRunDialog from '../src/runs/AutomationRunDialog';
import { AUTOMATION_RUN, CANCEL_RUN, WHATSAPP_BOT_NUMBERS } from '../src/queries';
import { renderWithProviders } from './testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo } from './hooks-mock';
import { botNumber, en, run } from './automation-fixtures';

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

const listNumbers = (numbers: ReturnType<typeof botNumber>[]) =>
  answerQuery(WHATSAPP_BOT_NUMBERS, { data: { whatsappBotNumbers: { provider: 'OPENWA', numbers } } });

beforeEach(() => {
  resetApollo();
  vi.mocked(notifySuccess).mockClear();
});

describe('useBotNumbers / useFlowNumbers', () => {
  it('asks nothing without a provider', () => {
    const { result } = renderHook(() => useBotNumbers(null));
    expect(result.current.numbers).toEqual([]);
    expect(queryOptions.get(WHATSAPP_BOT_NUMBERS)?.skip).toBe(true);
  });

  it('gives a bot’s numbers in the order it saved them, unknown ones included', () => {
    listNumbers([botNumber(), SUPPORT]);
    const { result } = renderHook(() => useFlowNumbers('OPENWA', ['acc2', 'old', 'acc1']));
    expect(result.current.map((number) => number.key)).toEqual(['acc2', 'old', 'acc1']);
    expect(result.current[1]).toEqual({ key: 'old', label: 'old', phone: '', status: '', ready: false });
  });

  it('is not loading once numbers are listed, even while they refresh', () => {
    answerQuery(WHATSAPP_BOT_NUMBERS, { loading: true, data: { whatsappBotNumbers: { provider: 'OPENWA', numbers: [botNumber()] } } });
    const { result } = renderHook(() => useBotNumbers('OPENWA'));
    expect(result.current.loading).toBe(false);
    expect(result.current.numbers).toHaveLength(1);
  });
});

describe('AutomationRunDialog', () => {
  it('stays closed without a run, and asks for nothing', () => {
    renderWithProviders(<AutomationRunDialog runId={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(queryOptions.get(AUTOMATION_RUN)?.skip).toBe(true);
  });

  it('opens one run by id and cancels it while it is open', async () => {
    answerQuery(AUTOMATION_RUN, { data: { automationRun: run({ id: 'R7', status: 'WAITING_REPLY' }) } });
    renderWithProviders(<AutomationRunDialog runId="R7" onClose={vi.fn()} />);
    expect(queryOptions.get(AUTOMATION_RUN)?.variables).toEqual({ id: 'R7' });
    fireEvent.click(within(screen.getByRole('dialog')).getByTestId('automation-run-cancel'));
    await waitFor(() => expect(mutationOf(CANCEL_RUN)).toHaveBeenCalledWith({ variables: { id: 'R7' } }));
    expect(notifySuccess).toHaveBeenCalledWith(en('ai.automation.runs.cancelled'));
  });

  it('shows a spinner, then says the run is gone, and closes', () => {
    answerQuery(AUTOMATION_RUN, { loading: true });
    const onClose = vi.fn();
    const { unmount } = renderWithProviders(<AutomationRunDialog runId="R7" onClose={onClose} />);
    expect(within(screen.getByRole('dialog')).getByTestId('loader')).toBeInTheDocument();
    unmount();

    answerQuery(AUTOMATION_RUN, { data: { automationRun: null } });
    renderWithProviders(<AutomationRunDialog runId="R7" onClose={onClose} />);
    expect(screen.getByText(en('ai.automation.runs.notFound'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en('shell.common.close') }));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the run query failing', () => {
    answerQuery(AUTOMATION_RUN, { error: new Error('Not allowed') });
    renderWithProviders(<AutomationRunDialog runId="R7" onClose={vi.fn()} />);
    expect(screen.getByText(/Not allowed/)).toBeInTheDocument();
  });
});
