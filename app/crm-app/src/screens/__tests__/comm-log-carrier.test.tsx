import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithTheme } from '@/test-utils';
import { CommLogItem, type CommLog } from '../lead/CommLogItem';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** A call in the Communication Log: the carrier it went through, and what that carrier billed. */

const log = (over: Partial<CommLog> = {}): CommLog => ({
  id: 'c1',
  type: 'CALL',
  direction: 'OUTBOUND',
  status: 'COMPLETED',
  subject: null,
  provider_name: null,
  contact_name: 'Rohit',
  contact_value: '9811000001',
  error_message: null,
  duration_seconds: 42,
  recording_url: null,
  transcript: null,
  transcript_status: 'NONE',
  from_number: '+918071234567',
  created_at: '2026-12-02T10:00:00.000Z',
  call_provider: 'VOBIZ',
  cost_amount: 1.25,
  cost_currency: 'INR',
  billed_seconds: 60,
  hangup_cause: 'NORMAL_CLEARING',
  ai_engine: null,
  ai_model: null,
  transcript_segments: [],
  summary: {
    status: 'NONE',
    text: '',
    key_points: [],
    sentiment: null,
    outcome: '',
    follow_ups: [],
    reminder_id: null,
    error: '',
  },
  ...over,
});

const open = (item: CommLog) => {
  renderWithTheme(<CommLogItem log={item} />);
  fireEvent.press(screen.getByText('Outgoing call'));
};

describe('CommLogItem carrier and cost', () => {
  it('names the carrier, and opens to its cost, billed seconds and why the call ended', () => {
    open(log());
    expect(screen.getByTestId('comm-carrier-c1')).toHaveTextContent('Vobiz');
    expect(screen.getByTestId('comm-billing-c1')).toHaveTextContent(
      /^Cost: ₹1\.25 · Billed 60s · Ended: NORMAL_CLEARING$/,
    );
  });

  it('says the cost is not reported yet, and leaves out what the carrier has not sent', () => {
    open(
      log({
        call_provider: 'TWILIO',
        cost_amount: null,
        cost_currency: null,
        billed_seconds: null,
        hangup_cause: null,
      }),
    );
    expect(screen.getByTestId('comm-carrier-c1')).toHaveTextContent('Twilio');
    expect(screen.getByTestId('comm-billing-c1')).toHaveTextContent(
      /^Cost: Cost not reported yet$/,
    );
  });

  it('marks a real-time AI call', () => {
    renderWithTheme(<CommLogItem log={log({ ai_engine: 'REALTIME' })} />);
    expect(screen.getByText('Real-time')).toBeOnTheScreen();
  });

  it('shows no carrier or cost for a call made on the phone’s own SIM', () => {
    open(log({ call_provider: null, cost_amount: null }));
    expect(screen.queryByTestId('comm-carrier-c1')).toBeNull();
    expect(screen.queryByTestId('comm-billing-c1')).toBeNull();
    expect(screen.queryByText('Real-time')).toBeNull();
  });
});
