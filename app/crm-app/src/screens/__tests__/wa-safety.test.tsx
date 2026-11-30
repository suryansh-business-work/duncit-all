import { act, fireEvent, screen } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import * as ops from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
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
type Handler = (vars: { input: Record<string, unknown> }) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

beforeEach(() => {
  jest.clearAllMocks();
  answers = new Map<unknown, Handler>([
    [ops.CrmAppWaSafetyDocument, () => ({ waSafety: SAFETY })],
    [
      ops.CrmAppWaSaveSafetyDocument,
      ({ input }) => ({ waSaveSafety: { ...SAFETY, ...input, health: 'OK', reasons: [] } }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: { input: Record<string, unknown> }) => {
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

  it('saves every limit and shows the use the server answered with', async () => {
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
