/** WhatsApp Preference: the reason asked once an opt-out is saved, and nothing asked otherwise. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import WhatsAppPreferencePage from '../WhatsAppPreferencePage';

vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, error: vi.fn() } } };
});
// The sign-in codes card reads another sheet and has a suite of its own.
vi.mock('../../account-page/comm-preference', () => ({ AuthMessagesCard: () => <div>auth-card</div> }));

const sheet = (marketing = true, reachable = true) => ({
  __typename: 'WaPreference',
  destination: reachable ? '919876543210' : '',
  reachable,
  updated_at: null,
  categories: [
    { __typename: 'WaPreferenceCategory', category: 'marketing', required: false, enabled: marketing },
    { __typename: 'WaPreferenceCategory', category: 'billing', required: true, enabled: true },
  ],
});

const failing: OpHandler = () => {
  throw new Error('offline');
};

function mount(over: Record<string, OpHandler> = {}) {
  const ops = opLink({
    MyWhatsappPreference: () => ({ myWhatsappPreference: sheet() }),
    SetMyWhatsappPreference: () => ({ setMyWhatsappPreference: sheet(false) }),
    SetAllMyWhatsappPreferences: () => ({ setAllMyWhatsappPreferences: sheet(false) }),
    NoteMyWhatsappOptOutReason: () => ({ noteMyWhatsappOptOutReason: true }),
    ...over,
  });
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter>
        <WhatsAppPreferencePage />
      </MemoryRouter>
    </MockedProvider>,
  );
  return ops;
}

const toggleOffers = async () => fireEvent.click(await screen.findByRole('switch', { name: 'Offers' }));

beforeEach(() => vi.clearAllMocks());

describe('WhatsAppPreferencePage', () => {
  it('asks why after one switch is saved off, and saves the answer', async () => {
    const ops = mount();
    await screen.findByTestId('whatsapp-preference-page');
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();

    await toggleOffers();
    fireEvent.click(await screen.findByTestId('opt-out-reason-PRIVACY'));
    expect(await screen.findByTestId('opt-out-reason-thanks')).toBeInTheDocument();
    expect(ops.callsTo('SetMyWhatsappPreference').map((call) => call.variables)).toEqual([{ category: 'marketing', enabled: false }]);
    expect(ops.callsTo('NoteMyWhatsappOptOutReason').map((call) => call.variables)).toEqual([{ reason: 'PRIVACY' }]);
  });

  it('asks why after everything is switched off', async () => {
    const ops = mount();
    fireEvent.click(await screen.findByTestId('whatsapp-preference-bulk'));
    fireEvent.click(await screen.findByTestId('whatsapp-preference-confirm-confirm'));
    expect(await screen.findByTestId('opt-out-reason')).toBeInTheDocument();
    expect(ops.callsTo('SetAllMyWhatsappPreferences').map((call) => call.variables)).toEqual([{ enabled: false }]);
  });

  it('asks nothing when something is switched back on', async () => {
    const ops = mount({
      MyWhatsappPreference: () => ({ myWhatsappPreference: sheet(false) }),
      SetAllMyWhatsappPreferences: () => ({ setAllMyWhatsappPreferences: sheet(true) }),
    });
    fireEvent.click(await screen.findByTestId('whatsapp-preference-bulk'));
    await waitFor(() => expect(ops.callsTo('SetAllMyWhatsappPreferences')[0]?.variables).toEqual({ enabled: true }));
    expect(await screen.findByTestId('whatsapp-preference-saved')).toBeInTheDocument();
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();
  });

  it('asks nothing about a change that did not save', async () => {
    mount({ SetMyWhatsappPreference: failing });
    await toggleOffers();
    expect(await screen.findByTestId('whatsapp-preference-save-error')).toBeInTheDocument();
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();
  });

  it('says the reason did not save and keeps the question, changing no switch', async () => {
    const ops = mount({ NoteMyWhatsappOptOutReason: failing });
    await toggleOffers();
    fireEvent.click(await screen.findByTestId('opt-out-reason-OTHER'));
    expect(await screen.findByTestId('opt-out-reason-failed')).toBeInTheDocument();
    expect(ops.callsTo('SetMyWhatsappPreference')).toHaveLength(1);
  });

  it('cannot be asked with no number to message: the switches are read-only', async () => {
    const ops = mount({ MyWhatsappPreference: () => ({ myWhatsappPreference: sheet(true, false) }) });
    expect(await screen.findByRole('switch', { name: 'Offers' })).toBeDisabled();
    expect(screen.getByTestId('whatsapp-preference-bulk')).toBeDisabled();
    expect(ops.callsTo('SetMyWhatsappPreference')).toEqual([]);
  });
});
