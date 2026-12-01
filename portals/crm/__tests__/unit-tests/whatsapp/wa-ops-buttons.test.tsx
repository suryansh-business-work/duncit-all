import '../helpers/agGridEnv';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { NotifyHost } from '@duncit/dialogs';
import WaOpsButtons from '@/components/wa-shared/WaOpsButtons';
import { reasonText } from '@/components/wa-shared/reasonText';
import { WA_GATEWAY_LOGS, WA_OPS_STATUS, WA_SAFETY, WA_SAVE_SAFETY } from '@/components/wa-shared/waOps.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { englishT } from '../helpers/englishT';
import { accountsMock, opsMock, pageMock, recordingMock, safety, twoAccounts } from './fixtures';

const renderButtons = (mocks: MockedResponse[], accounts = accountsMock()) =>
  renderWithApollo(
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <WaOpsButtons />
      <NotifyHost />
    </LocalizationProvider>,
    [accounts, ...mocks],
  );
const safetyMock = (value = safety()): MockedResponse => ({
  request: { query: WA_SAFETY, variables: () => true },
  result: { data: { waSafety: value } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

beforeEach(() => {
  window.localStorage.clear();
});

describe('WaOpsButtons', () => {
  it('shows a healthy number and no open logs', async () => {
    renderButtons([opsMock()]);
    expect(screen.getByText('Sending health is not known yet')).toBeInTheDocument();
    const chip = await screen.findByText('Sending health: Healthy');
    fireEvent.mouseOver(chip);
    expect(await screen.findByText('Nothing is limiting sending right now.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logs' })).toBeInTheDocument();
  });

  it('counts open errors and warnings, and lists what limits sending', async () => {
    renderButtons([opsMock({ health: 'STOP', reasons: ['NOT_CONNECTED', 'DAILY_LIMIT'] }, { open_errors: 2, open_warnings: 1 })]);
    fireEvent.mouseOver(await screen.findByText('Sending health: Stop sending'));
    const tip = within(await screen.findByRole('tooltip'));
    expect(tip.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'The WhatsApp number is not connected',
      'Today’s limit is reached',
    ]);
    expect(screen.getByRole('button', { name: 'Logs, 3 open problems' })).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('keeps its buttons when the status cannot be read', async () => {
    renderButtons([{ request: { query: WA_OPS_STATUS }, error: new Error('Network down') }]);
    expect(await screen.findByText('Sending health is not known yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sending limits' })).toBeEnabled();
  });

  it('opens the logs full screen and closes them', async () => {
    const logs = pageMock(WA_GATEWAY_LOGS, 'waGatewayLogs', []);
    renderButtons([opsMock(), logs.mock]);
    fireEvent.click(screen.getByRole('button', { name: 'Logs' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Gateway logs' }));
    expect(await dialog.findByText('No logs here. That is good news.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('WaSafetyDialog', () => {
  const open = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sending limits' }));
    return within(await screen.findByRole('dialog', { name: 'Sending limits' }));
  };

  it('shows today’s use against the limits, and what is limiting sending', async () => {
    renderButtons([
      opsMock(),
      safetyMock(safety({ sent_today: 60, sent_last_hour: 12, health: 'STOP', reasons: ['FAILING'], consecutive_failures: 3, next_send_at: '2026-11-30T10:00:00.000Z' })),
    ]);
    const dialog = await open();
    const usage = within(await dialog.findByTestId('wa-usage'));
    expect(usage.getByRole('progressbar', { name: 'Sent today' })).toHaveAttribute('aria-valuenow', '100');
    expect(usage.getByRole('progressbar', { name: 'Sent in the last hour' })).toHaveAttribute('aria-valuenow', '80');
    expect(usage.getByText('12 of 15')).toBeInTheDocument();
    expect(usage.getByText('3 messages failed in a row')).toBeInTheDocument();
    expect(usage.getByText(/Next bulk message on/)).toBeInTheDocument();
    expect(dialog.getByTestId('wa-safety-warnings')).toHaveTextContent('Several messages failed in a row');
    expect(dialog.getByText(/start small/)).toBeInTheDocument();
  });

  it('saves the limits, says so and closes', async () => {
    const save = recordingMock(WA_SAVE_SAFETY, { data: { waSaveSafety: safety({ daily_limit: 80 }) } });
    renderButtons([opsMock(), safetyMock(), save.mock]);
    const dialog = await open();
    fireEvent.change(await dialog.findByTestId('wa-safety-daily_limit'), { target: { value: '80' } });
    fireEvent.click(dialog.getByTestId('wa-safety-save'));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('Sending limits saved');
    // Only what the form edits is sent: today's use is the server's own.
    const { __typename, account_id, account_phone, sent_today, sent_last_hour, new_contacts_today, consecutive_failures, next_send_at, health, reasons, ...edited } = safety({
      daily_limit: 80,
    });
    expect(save.seen).toHaveBeenCalledWith({ input: edited });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the form open with the server’s reason when a save fails', async () => {
    renderButtons([
      opsMock(),
      safetyMock(),
      { request: { query: WA_SAVE_SAFETY, variables: () => true }, error: new Error('Only a manager can change limits.') },
    ]);
    const dialog = await open();
    fireEvent.click(await dialog.findByTestId('wa-safety-save'));
    expect(await dialog.findByText('Only a manager can change limits.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows the use of one account when several are connected', async () => {
    const seen = vi.fn((_variables: Record<string, unknown>) => true);
    const limits: MockedResponse = {
      request: { query: WA_SAFETY, variables: seen },
      result: (variables: Record<string, unknown> = {}) => ({
        data: { waSafety: safety(variables.account_id === 'a1' ? { account_id: 'a1', sent_today: 30 } : { sent_today: 12 }) },
      }),
      maxUsageCount: Number.POSITIVE_INFINITY,
    };
    renderButtons([opsMock(), limits], accountsMock(twoAccounts()));
    const dialog = await open();
    expect(await dialog.findByText('12 of 60')).toBeInTheDocument();
    fireEvent.mouseDown(await dialog.findByRole('combobox', { name: 'Used by' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Meera (+919800000002)' }));
    expect(await dialog.findByText('30 of 60')).toBeInTheDocument();
    expect(seen).toHaveBeenLastCalledWith({ account_id: 'a1' });
  });

  it('asks for no account while there is only one', async () => {
    renderButtons([opsMock(), safetyMock()]);
    const dialog = await open();
    expect(await dialog.findByTestId('wa-usage')).toBeInTheDocument();
    expect(dialog.queryByRole('combobox', { name: 'Used by' })).toBeNull();
  });

  it('says when the limits cannot be read', async () => {
    renderButtons([opsMock(), { request: { query: WA_SAFETY, variables: () => true }, error: new Error('Limits are unavailable') }]);
    const dialog = await open();
    expect(await dialog.findByText('Limits are unavailable')).toBeInTheDocument();
  });
});

describe('reasonText', () => {
  it('turns a known code into its sentence and leaves the server’s own words alone', () => {
    const t = englishT();
    expect(reasonText(t, 'OUTSIDE_HOURS')).toBe('Outside the sending hours');
    expect(reasonText(t, 'The gateway said no')).toBe('The gateway said no');
    expect(reasonText(t, 'toString')).toBe('toString');
  });
});
