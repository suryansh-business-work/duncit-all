/** Offers and news: what each channel says, what a tap saves, and what a failure leaves behind. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import MarketingPreferencePage from '..';

vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, error: vi.fn() } } };
});

const row = (channel: string, over: Record<string, unknown> = {}) => ({
  __typename: 'MarketingConsent',
  channel,
  reachable: true,
  enabled: true,
  agreed: false,
  agreed_at: null,
  ...over,
});
const start = [row('EMAIL'), row('WHATSAPP', { reachable: false, enabled: false }), row('PUSH', { agreed: true, agreed_at: '2026-12-20T10:00:00.000Z' })];
const failing: OpHandler = () => {
  throw new Error('offline');
};

function mount(over: Record<string, OpHandler> = {}) {
  const ops = opLink({ MyMarketingConsents: () => ({ myMarketingConsents: start }), ...over });
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter>
        <MarketingPreferencePage />
      </MemoryRouter>
    </MockedProvider>,
  );
  return ops;
}
const channel = async (name: string) => within(await screen.findByTestId(`marketing-consent-${name}`));

beforeEach(() => vi.clearAllMocks());

describe('MarketingPreferencePage', () => {
  it('shows a yes with its date, asks where there is none, and says why a channel cannot be chosen', async () => {
    mount();
    expect(screen.getByTestId('marketing-preference-loading')).toBeInTheDocument();
    const email = await channel('EMAIL');
    expect(email.getByText('This is on, but you have not told us yes or no yet.')).toBeInTheDocument();
    expect(email.getByRole('switch', { name: /by email/ })).toBeChecked();
    const whatsapp = await channel('WHATSAPP');
    expect(whatsapp.getByRole('switch')).toBeDisabled();
    expect(whatsapp.getByText('Add a phone number to your account to choose this.')).toBeInTheDocument();
    const push = await channel('PUSH');
    expect(push.getByText(/^You said yes on /)).toBeInTheDocument();
    expect(push.queryByRole('button')).not.toBeInTheDocument();
  });

  it('records a yes from the button, and shows what the server then holds', async () => {
    const saved = vi.fn((_vars: unknown) => ({ setMyMarketingConsent: [row('EMAIL', { agreed: true, agreed_at: '2026-12-27T10:00:00.000Z' }), start[1], start[2]] }));
    mount({ SetMyMarketingConsent: saved });
    const email = await channel('EMAIL');
    fireEvent.click(email.getByRole('button', { name: 'Yes, keep it on' }));
    expect(await email.findByText(/^You said yes on /)).toBeInTheDocument();
    expect(saved.mock.calls[0][0]).toEqual({ channel: 'EMAIL', agreed: true });
  });

  it('records a no from the switch', async () => {
    const saved = vi.fn((_vars: unknown) => ({ setMyMarketingConsent: [start[0], start[1], row('PUSH', { enabled: false })] }));
    mount({ SetMyMarketingConsent: saved });
    const push = await channel('PUSH');
    fireEvent.click(push.getByRole('switch'));
    await waitFor(() => expect(push.getByRole('switch')).not.toBeChecked());
    expect(saved.mock.calls[0][0]).toEqual({ channel: 'PUSH', agreed: false });
  });

  it('keeps the old answer and says so when a save fails', async () => {
    mount({ SetMyMarketingConsent: failing });
    const push = await channel('PUSH');
    fireEvent.click(push.getByRole('switch'));
    expect(await screen.findByText('Could not save your choice. Please try again.')).toBeInTheDocument();
    expect(push.getByRole('switch')).toBeChecked();
    expect(logs.mWeb.error).toHaveBeenCalledWith('useMarketingConsents', 'save', expect.objectContaining({ channel: 'PUSH', agreed: false }));
  });

  it('says it could not load rather than showing switches', async () => {
    mount({ MyMarketingConsents: failing });
    expect(await screen.findByTestId('marketing-preference-error')).toHaveTextContent('Could not load your choices.');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
