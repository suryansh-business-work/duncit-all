import { act, fireEvent, screen } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import * as ops from '@/graphql/waOps';
import { CrmAppWhatsappAccountsDocument } from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme, waAccount } from '@/test-utils';
import { crmTheme } from '../../../tamagui.config';
import { WaSafetyScreen } from '../wa/safety/WaSafetyScreen';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** Sending limits: today's use, what limits sending, and the limits form with the server's own rules. */

const request = gqlRequest as jest.Mock;
const SAFETY = {
  daily_limit: 60,
  hourly_limit: 15,
  new_contacts_daily_limit: 30,
  min_gap_seconds: 45,
  max_gap_seconds: 120,
  send_from: '09:00',
  send_until: '20:00',
  cooldown_days: 7,
  max_consecutive_failures: 3,
  check_numbers: true,
  opt_out_keywords: ['stop'],
  opt_out_footer: 'Reply STOP to opt out',
  auto_pause: true,
  sync_messages: false,
  sent_today: 60,
  sent_last_hour: 12,
  new_contacts_today: 3,
  consecutive_failures: 2,
  next_send_at: '2026-11-30T10:00:00.000Z',
  health: 'STOP',
  reasons: ['DAILY_LIMIT', 'SOMETHING_NEW'],
};
type Vars = { input: Record<string, unknown>; account_id?: string | null };
type Handler = (vars: Vars) => unknown;
let saved: Record<string, unknown>;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

beforeEach(() => {
  jest.clearAllMocks();
  saved = {};
  answers = new Map<unknown, Handler>([
    [CrmAppWhatsappAccountsDocument, () => ({ waAccounts: [waAccount()] })],
    [ops.CrmAppWaSafetyDocument, () => ({ waSafety: { ...SAFETY, ...saved } })],
    [
      ops.CrmAppWaSaveSafetyDocument,
      ({ input }) => {
        saved = { ...input, health: 'OK', reasons: [] };
        return { waSaveSafety: { account_id: 'default' } };
      },
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Vars) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('WaSafetyScreen', () => {
  it('shows today’s use, what limits sending now, and the advice', async () => {
    renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByText('60 of 60')).toBeOnTheScreen();
    expect(screen.getByText('12 of 15')).toBeOnTheScreen();
    expect(screen.getByText('3 of 30')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sent today').props.accessibilityValue).toMatchObject({
      now: 100,
    });
    expect(screen.getByText('2 messages failed in a row')).toBeOnTheScreen();
    expect(screen.getByText(/Next bulk message on/)).toBeOnTheScreen();
    expect(screen.getByText('Today’s limit is reached')).toBeOnTheScreen();
    // A code this build does not know is shown as it came.
    expect(screen.getByText('SOMETHING_NEW')).toBeOnTheScreen();
    expect(screen.getByText(/start small/)).toBeOnTheScreen();
  });

  it('warns in amber when sending is only limited, and names no failures or next message', async () => {
    const limited = { health: 'CAUTION', consecutive_failures: 0, next_send_at: null };
    const { unmount } = renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByTestId('wa-safety-warnings')).toHaveStyle({
      backgroundColor: crmTheme('light').dangerSoft,
    });
    unmount();
    answers.set(ops.CrmAppWaSafetyDocument, () => ({ waSafety: { ...SAFETY, ...limited } }));
    renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByTestId('wa-safety-warnings')).toHaveStyle({
      backgroundColor: crmTheme('light').warningSoft,
    });
    expect(screen.getByText('Today’s limit is reached')).toBeOnTheScreen();
    expect(screen.queryByText(/failed in a row/)).toBeNull();
    expect(screen.queryByText(/Next bulk message/)).toBeNull();
  });

  it('shows a dash for a time that is not set, and asks for it before saving', async () => {
    answers.set(ops.CrmAppWaSafetyDocument, () => ({ waSafety: { ...SAFETY, send_from: '' } }));
    renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByTestId('wa-safety-send_from')).toHaveTextContent(/—$/);
    expect(screen.getByText('Bulk sends run only between these hours.')).toBeOnTheScreen();
    await press('wa-safety-save');
    expect(await screen.findByText('Enter a time like 09:00.')).toBeOnTheScreen();
    expect(screen.queryByText('Bulk sends run only between these hours.')).toBeNull();
    expect(callsTo(ops.CrmAppWaSaveSafetyDocument)).toHaveLength(0);
  });

  it('saves every limit and reads the use again', async () => {
    (DateTimePickerAndroid.open as jest.Mock).mockImplementation(
      ({ onChange }: { onChange: (e: { type: string }, d?: Date) => void }) =>
        onChange({ type: 'set' }, new Date(2026, 10, 30, 21, 30)),
    );
    renderWithTheme(<WaSafetyScreen />);
    await screen.findByTestId('wa-safety-form');
    type('wa-safety-daily_limit', '80');
    type('wa-safety-keywords-input', 'unsubscribe');
    fireEvent(screen.getByTestId('wa-safety-keywords-input'), 'submitEditing');
    type('wa-safety-footer', 'Reply STOP');
    fireEvent.press(screen.getByTestId('wa-safety-sync'));
    await press('wa-safety-send_until');
    await press('wa-safety-save');
    expect(callsTo(ops.CrmAppWaSaveSafetyDocument)[0]?.[1]).toEqual({
      input: {
        daily_limit: 80,
        hourly_limit: 15,
        new_contacts_daily_limit: 30,
        min_gap_seconds: 45,
        max_gap_seconds: 120,
        send_from: '09:00',
        send_until: '21:30',
        cooldown_days: 7,
        max_consecutive_failures: 3,
        check_numbers: true,
        opt_out_keywords: ['stop', 'unsubscribe'],
        opt_out_footer: 'Reply STOP',
        auto_pause: true,
        sync_messages: true,
      },
    });
    expect(await screen.findByTestId('wa-safety-saved')).toHaveTextContent(/Sending limits saved/);
    expect(screen.getByText('60 of 80')).toBeOnTheScreen();
    expect(callsTo(ops.CrmAppWaSafetyDocument)).toHaveLength(2);
    expect(screen.queryByTestId('wa-safety-warnings')).toBeNull();
  });

  it('refuses limits that contradict each other or are missing, without asking the server', async () => {
    renderWithTheme(<WaSafetyScreen />);
    await screen.findByTestId('wa-safety-form');
    type('wa-safety-daily_limit', '');
    type('wa-safety-max_gap_seconds', '30');
    type('wa-safety-hourly_limit', '900');
    fireEvent.press(screen.getByTestId('wa-safety-keywords-picked-stop'));
    await press('wa-safety-save');
    expect(await screen.findByTestId('wa-safety-daily_limit-error')).toHaveTextContent(
      'Enter a whole number.',
    );
    expect(screen.getByTestId('wa-safety-hourly_limit-error')).toHaveTextContent(
      'Enter a number from 1 to 60.',
    );
    expect(screen.getByTestId('wa-safety-keywords-error')).toHaveTextContent(
      'Keep at least one opt-out word.',
    );
    type('wa-safety-daily_limit', '20');
    type('wa-safety-hourly_limit', '10');
    type('wa-safety-keywords-input', 'stop');
    fireEvent.press(screen.getByTestId('wa-safety-keywords-add'));
    await press('wa-safety-save');
    expect(await screen.findByTestId('wa-safety-max_gap_seconds-error')).toHaveTextContent(
      'The longest gap cannot be shorter than the shortest one.',
    );
    expect(screen.getByTestId('wa-safety-new_contacts_daily_limit-error')).toHaveTextContent(
      'This cannot be more than the daily limit.',
    );
    expect(callsTo(ops.CrmAppWaSaveSafetyDocument)).toHaveLength(0);
  });

  it('keeps the form with the reason when saving fails', async () => {
    answers.set(ops.CrmAppWaSaveSafetyDocument, () => {
      throw new Error('Only a CRM manager can change the limits');
    });
    renderWithTheme(<WaSafetyScreen />);
    await screen.findByTestId('wa-safety-form');
    await press('wa-safety-save');
    expect(await screen.findByTestId('wa-safety-error')).toHaveTextContent(
      'Only a CRM manager can change the limits',
    );
    expect(screen.queryByTestId('wa-safety-saved')).toBeNull();
  });

  it('shows the use of the account chosen, and starts over for each one', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [waAccount(), waAccount({ id: 'acc2', phone: '919800000002', name: null })],
    }));
    let answer: (value: unknown) => void = () => undefined;
    answers.set(ops.CrmAppWaSafetyDocument, ({ account_id }) =>
      account_id === 'acc2'
        ? new Promise((resolve) => {
            answer = resolve;
          })
        : { waSafety: SAFETY },
    );
    renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByText('60 of 60')).toBeOnTheScreen();
    expect(await screen.findByTestId('wa-safety-account')).toHaveProp(
      'aria-label',
      'Used by: The first connected account',
    );
    expect(callsTo(ops.CrmAppWaSafetyDocument)[0]?.[1]).toEqual({ account_id: null });
    await press('wa-safety-account');
    await press('wa-safety-account-acc2');
    expect(callsTo(ops.CrmAppWaSafetyDocument).at(-1)?.[1]).toEqual({ account_id: 'acc2' });
    // Never the first account's use under the second one's name.
    expect(screen.queryByText('60 of 60')).toBeNull();
    await act(async () => answer({ waSafety: { ...SAFETY, sent_today: 4, reasons: [] } }));
    expect(await screen.findByText('4 of 60')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-safety-warnings')).toBeNull();
    await press('wa-safety-account');
    await press('wa-safety-account-');
    expect(await screen.findByText('60 of 60')).toBeOnTheScreen();
  });

  it('asks nothing about accounts while only one is connected', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [waAccount(), waAccount({ id: 'acc2', status: 'DISCONNECTED' })],
    }));
    renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByTestId('wa-safety-form')).toBeOnTheScreen();
    expect(callsTo(CrmAppWhatsappAccountsDocument)[0]?.[1]).toEqual({ refresh: false });
    expect(screen.queryByTestId('wa-safety-account')).toBeNull();
  });

  it('retries when the limits could not be read', async () => {
    answers.set(ops.CrmAppWaSafetyDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<WaSafetyScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    answers.set(ops.CrmAppWaSafetyDocument, () => ({ waSafety: SAFETY }));
    await press('state-retry');
    expect(await screen.findByTestId('wa-safety-form')).toBeOnTheScreen();
  });
});
