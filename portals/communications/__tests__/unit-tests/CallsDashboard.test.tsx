import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({
  stats: undefined as unknown,
  statsError: undefined as unknown,
  account: undefined as unknown,
  accountError: undefined as unknown,
  days: [] as number[],
}));
const opName = (doc: { definitions: Array<{ name?: { value: string } }> }) => doc.definitions[0].name?.value ?? '';
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (doc: Parameters<typeof opName>[0], options?: { variables?: { days?: number } }) => {
    if (opName(doc) === 'VobizAccount') {
      return { data: m.account === undefined ? undefined : { vobizAccount: m.account }, error: m.accountError };
    }
    m.days.push(options?.variables?.days ?? 0);
    return { data: m.stats === undefined ? undefined : { crmCallStats: m.stats }, error: m.statsError };
  },
}));

import CallsDashboardPage from '../../src/pages/calls/dashboard';

const provider = (over: Record<string, unknown> = {}) => ({
  provider: 'TWILIO',
  calls: 10,
  answered: 6,
  failed: 2,
  ai_calls: 3,
  talk_seconds: 125,
  cost: 12.5,
  currency: 'INR',
  costed_calls: 5,
  avg_cost_per_call: 2.5,
  ...over,
});
const latency = (over: Record<string, unknown> = {}) => ({
  turns: 42,
  avg_stt_ms: 120.4,
  avg_llm_first_token_ms: 340,
  avg_tts_first_audio_ms: 210,
  avg_total_ms: 700,
  p95_total_ms: null,
  ...over,
});
const account = (over: Record<string, unknown> = {}) => ({
  configured: true,
  missing: [],
  currency: 'INR',
  balance: 500,
  available_balance: 450,
  reserved: 50,
  promotional_balance: null,
  credit_limit: 0,
  postpaid: false,
  low_balance_threshold: 100,
  low_balance: false,
  rate_per_minute: 0.6,
  billing_increment_seconds: 1,
  minimum_duration_seconds: 60,
  error: '',
  ...over,
});
/** The value a MetricList pairs with `label`. */
const metric = (scope: HTMLElement, label: string) =>
  within(scope).getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
const card = (heading: string) => screen.getByRole('heading', { name: heading }).closest('.MuiCard-root') as HTMLElement;

beforeEach(() => {
  m.stats = { from: '', to: '', providers: [provider(), provider({ provider: 'VOBIZ', costed_calls: 0, cost: 0, currency: '', avg_cost_per_call: null })], ai_latency: latency() };
  m.statsError = undefined;
  m.account = account();
  m.accountError = undefined;
  m.days = [];
});

describe('Calls dashboard', () => {
  it('shows each carrier with answer rate, talk time and cost, and a dash for a carrier with no cost yet', () => {
    renderWithProviders(<CallsDashboardPage />);
    const twilio = card('Twilio');
    expect(metric(twilio, 'Calls')).toHaveTextContent('10');
    expect(metric(twilio, 'Answered')).toHaveTextContent('6 (60%)');
    expect(metric(twilio, 'Talk time')).toHaveTextContent('2:05');
    expect(metric(twilio, 'Total cost')).toHaveTextContent('₹12.50');
    expect(metric(twilio, 'Total cost')).toHaveTextContent('5 of 10 calls have a cost');
    expect(metric(twilio, 'Average cost per answered call')).toHaveTextContent('₹2.50');
    expect(metric(twilio, 'AI calls')).toHaveTextContent('3');
    const vobiz = card('Vobiz');
    expect(metric(vobiz, 'Total cost')).toHaveTextContent(/^—/);
    expect(metric(vobiz, 'Average cost per answered call')).toHaveTextContent('—');
  });

  it('shows the AI agent latency, with a dash for a stage that was not measured', () => {
    renderWithProviders(<CallsDashboardPage />);
    const ai = card('AI call latency');
    expect(within(ai).getByText('Averaged over 42 AI turns')).toBeInTheDocument();
    expect(metric(ai, 'Speech to text')).toHaveTextContent('120 ms');
    expect(metric(ai, 'End to end, average')).toHaveTextContent('700 ms');
    expect(metric(ai, 'End to end, 95th percentile')).toHaveTextContent('—');
  });

  it('says so when the period had no calls and no AI turns', () => {
    m.stats = { from: '', to: '', providers: [], ai_latency: latency({ turns: 0 }) };
    renderWithProviders(<CallsDashboardPage />);
    expect(screen.getByText('No calls in this period.')).toBeInTheDocument();
    expect(screen.getByText('No real-time AI turns in this period.')).toBeInTheDocument();
  });

  it('shows progress until the stats arrive, then the error when they fail', () => {
    m.stats = undefined;
    const first = renderWithProviders(<CallsDashboardPage />);
    expect(screen.getByRole('progressbar', { name: 'Calls' })).toBeInTheDocument();
    first.unmount();
    m.statsError = new Error('stats are down');
    renderWithProviders(<CallsDashboardPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('stats are down');
  });

  it('asks for the period picked', () => {
    renderWithProviders(<CallsDashboardPage />);
    expect(m.days.at(-1)).toBe(30);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(screen.getByRole('option', { name: 'Last 90 days' }));
    expect(m.days.at(-1)).toBe(90);
  });
});

describe('Vobiz credit card', () => {
  it('shows the balance, reservation and price tier', () => {
    renderWithProviders(<CallsDashboardPage />);
    const credit = card('Vobiz credit');
    expect(metric(credit, 'Available balance')).toHaveTextContent('₹450.00');
    expect(metric(credit, 'Reserved')).toHaveTextContent('₹50.00');
    expect(metric(credit, 'Promotional balance')).toHaveTextContent('—');
    expect(metric(credit, 'Rate per minute')).toHaveTextContent('₹0.60');
    expect(metric(credit, 'Billing')).toHaveTextContent('Every 1s, at least 60s');
    expect(within(credit).queryByText('Low balance')).not.toBeInTheDocument();
    expect(within(credit).queryByText('Postpaid')).not.toBeInTheDocument();
  });

  it('warns when the credit is low, and names a postpaid account', () => {
    m.account = account({ low_balance: true, postpaid: true, billing_increment_seconds: null, minimum_duration_seconds: null });
    renderWithProviders(<CallsDashboardPage />);
    const credit = card('Vobiz credit');
    expect(within(credit).getByText('Low balance')).toBeInTheDocument();
    expect(metric(credit, 'Available balance')).toHaveTextContent('at or under the ₹100.00 alert');
    expect(metric(credit, 'Credit limit')).toHaveTextContent('Postpaid');
    expect(metric(credit, 'Billing')).toHaveTextContent('Every —s, at least —s');
  });

  it('sends the operator to Carrier Settings, naming the missing fields, when Vobiz is not set up', () => {
    m.account = account({ configured: false, missing: ['auth_id', 'custom_field'] });
    renderWithProviders(<CallsDashboardPage />);
    expect(screen.getByText(/Vobiz is not set up yet/)).toBeInTheDocument();
    expect(screen.getByText('Missing: Auth ID, custom_field')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Carrier Settings' })).toHaveAttribute('href', '/calls/settings?selectedtab=vobiz');
  });

  it('names no fields when nothing is listed as missing', () => {
    m.account = account({ configured: false, missing: [] });
    renderWithProviders(<CallsDashboardPage />);
    expect(screen.queryByText(/^Missing:/)).not.toBeInTheDocument();
  });

  it('says why Vobiz could not be read', () => {
    m.account = account({ error: 'Vobiz timed out' });
    renderWithProviders(<CallsDashboardPage />);
    expect(screen.getByText('Vobiz could not be read: Vobiz timed out')).toBeInTheDocument();
  });

  it('shows progress while loading and the request error when it fails', () => {
    m.account = undefined;
    const first = renderWithProviders(<CallsDashboardPage />);
    expect(screen.getByRole('progressbar', { name: 'Vobiz credit' })).toBeInTheDocument();
    first.unmount();
    m.accountError = new Error('forbidden');
    renderWithProviders(<CallsDashboardPage />);
    expect(within(card('Vobiz credit')).getByRole('alert')).toHaveTextContent('forbidden');
  });
});
