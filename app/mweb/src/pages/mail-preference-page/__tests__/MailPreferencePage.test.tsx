/**
 * Mail Preference, signed in and from an unsubscribe link: which message a
 * change is attributed to, and the reason asked once it is saved.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import MailPreferencePage from '../MailPreferencePage';

const account = vi.hoisted(() => ({ me: undefined as undefined | { email: string | null } }));
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: account.me }) }));
vi.mock('../../../components/AddContactPrompt', () => ({
  default: (p: { channel: string; testId: string; onAdded: () => void }) => (
    <button type="button" data-testid={p.testId} data-channel={p.channel} onClick={p.onAdded} />
  ),
}));

vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, error: vi.fn() } } };
});
// The sign-in codes card reads another sheet and has a suite of its own.
vi.mock('../../account-page/comm-preference', () => ({ AuthMessagesCard: () => <div>auth-card</div> }));

const sheet = (marketing = true) => ({
  __typename: 'MailPreference',
  email: 'asha@example.com',
  updated_at: null,
  categories: [
    { __typename: 'MailPreferenceCategory', category: 'marketing', required: false, enabled: marketing },
    { __typename: 'MailPreferenceCategory', category: 'billing', required: true, enabled: true },
  ],
});

const LINK = '/unsubscribe?e=ZW1haWw&t=sig';
const TOKEN = { e: 'ZW1haWw', t: 'sig' };
const failing: OpHandler = () => {
  throw new Error('offline');
};

const handlers = (over: Record<string, OpHandler> = {}): Record<string, OpHandler> => ({
  MyMailPreferences: () => ({ myMailPreferences: sheet() }),
  SetMyMailPreference: () => ({ setMyMailPreference: sheet(false) }),
  SetAllMyMailPreferences: () => ({ setAllMyMailPreferences: sheet(false) }),
  NoteMyMailOptOutReason: () => ({ noteMyMailOptOutReason: true }),
  MailPreferencesByToken: () => ({ mailPreferencesByToken: sheet() }),
  SetMailPreferenceByToken: () => ({ setMailPreferenceByToken: sheet(false) }),
  UnsubscribeAllByToken: () => ({ unsubscribeAllByToken: sheet(false) }),
  NoteMailOptOutReasonByToken: () => ({ noteMailOptOutReasonByToken: true }),
  ...over,
});

function mount(address: string, over: Record<string, OpHandler> = {}) {
  const ops = opLink(handlers(over));
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter initialEntries={[address]}>
        <MailPreferencePage fromLink={address.startsWith('/unsubscribe')} />
      </MemoryRouter>
    </MockedProvider>,
  );
  return ops;
}

const toggleMarketing = async () => fireEvent.click(await screen.findByRole('switch', { name: 'Marketing' }));
const stopEverything = async () => {
  fireEvent.click(await screen.findByTestId('mail-preference-page-bulk-button'));
  fireEvent.click(await screen.findByTestId('mail-preference-confirm-confirm'));
};

beforeEach(() => {
  vi.clearAllMocks();
  account.me = undefined;
});

describe('an account with no email address', () => {
  it('is offered the add step instead of a load error, and re-reads after adding', async () => {
    account.me = { email: null };
    const ops = mount('/account/mail-preference', { MyMailPreferences: failing });
    const add = await screen.findByTestId('mail-preference-add-email');
    expect(add).toHaveAttribute('data-channel', 'EMAIL');
    expect(screen.queryByTestId('mail-preference-page-load-error')).not.toBeInTheDocument();

    fireEvent.click(add);
    await waitFor(() => expect(ops.callsTo('MyMailPreferences')).toHaveLength(2));
  });

  it('leaves an unsubscribe link working for whoever is signed in', async () => {
    account.me = { email: null };
    mount(LINK);
    expect(await screen.findByTestId('mail-preference-page')).toBeInTheDocument();
    expect(screen.queryByTestId('mail-preference-add-email')).not.toBeInTheDocument();
  });
});

describe('signed in', () => {
  it('asks why only after the switch is saved, and saves the answer', async () => {
    const ops = mount('/account/mail-preference');
    await screen.findByTestId('mail-preference-page');
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();

    await toggleMarketing();
    expect(await screen.findByTestId('opt-out-reason')).toBeInTheDocument();
    expect(ops.callsTo('SetMyMailPreference').map((call) => call.variables)).toEqual([
      { category: 'marketing', enabled: false, ref: null },
    ]);

    fireEvent.click(screen.getByTestId('opt-out-reason-TOO_MANY'));
    expect(await screen.findByTestId('opt-out-reason-thanks')).toHaveTextContent('Thanks for telling us.');
    expect(ops.callsTo('NoteMyMailOptOutReason').map((call) => call.variables)).toEqual([{ reason: 'TOO_MANY' }]);
  });

  it('carries the message they came from into what they change', async () => {
    const ops = mount('/account/mail-preference?r=campaign%3Adiwali');
    await toggleMarketing();
    await screen.findByTestId('opt-out-reason');
    expect(ops.callsTo('SetMyMailPreference')[0]?.variables).toMatchObject({ ref: 'campaign:diwali' });
  });

  it('stops everything in one confirmed action, and asks why once', async () => {
    const ops = mount('/account/mail-preference?r=template%3Awelcome');
    await stopEverything();
    expect(await screen.findByTestId('opt-out-reason')).toBeInTheDocument();
    expect(ops.callsTo('SetAllMyMailPreferences').map((call) => call.variables)).toEqual([
      { enabled: false, ref: 'template:welcome' },
    ]);
  });

  it('asks nothing when something is switched back on', async () => {
    const ops = mount('/account/mail-preference', {
      MyMailPreferences: () => ({ myMailPreferences: sheet(false) }),
      SetMyMailPreference: () => ({ setMyMailPreference: sheet(true) }),
    });
    await toggleMarketing();
    await waitFor(() => expect(ops.callsTo('SetMyMailPreference')).toHaveLength(1));
    expect(await screen.findByText('Preferences updated')).toBeInTheDocument();
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();
  });

  it('asks nothing about a change that did not save', async () => {
    mount('/account/mail-preference', { SetMyMailPreference: failing });
    await toggleMarketing();
    expect(await screen.findByTestId('mail-preference-page-save-failed')).toBeInTheDocument();
    expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument();
  });

  it('is put away by Skip without telling the server anything', async () => {
    const ops = mount('/account/mail-preference');
    await toggleMarketing();
    fireEvent.click(await screen.findByTestId('opt-out-reason-skip'));
    await waitFor(() => expect(screen.queryByTestId('opt-out-reason')).not.toBeInTheDocument());
    expect(ops.callsTo('NoteMyMailOptOutReason')).toEqual([]);
  });

  it('says the reason did not save, and leaves the opt-out as it was', async () => {
    const ops = mount('/account/mail-preference', { NoteMyMailOptOutReason: failing });
    await toggleMarketing();
    fireEvent.click(await screen.findByTestId('opt-out-reason-OTHER'));
    expect(await screen.findByTestId('opt-out-reason-failed')).toBeInTheDocument();
    expect(screen.getByTestId('opt-out-reason')).toBeInTheDocument();
    expect(ops.callsTo('SetMyMailPreference')).toHaveLength(1);
  });
});

describe('from an unsubscribe link', () => {
  it('signs every change and the reason with the link, and names its message', async () => {
    const ops = mount(`${LINK}&r=template%3Apod-reminder`);
    expect(await screen.findByText('Unsubscribe')).toBeInTheDocument();
    expect(screen.queryByText('auth-card')).not.toBeInTheDocument();
    await toggleMarketing();
    fireEvent.click(await screen.findByTestId('opt-out-reason-NEVER_ASKED'));
    await screen.findByTestId('opt-out-reason-thanks');
    expect(ops.callsTo('SetMailPreferenceByToken').map((call) => call.variables)).toEqual([
      { ...TOKEN, category: 'marketing', enabled: false, ref: 'template:pod-reminder' },
    ]);
    expect(ops.callsTo('NoteMailOptOutReasonByToken').map((call) => call.variables)).toEqual([
      { ...TOKEN, reason: 'NEVER_ASKED' },
    ]);
    expect(ops.callsTo('SetMyMailPreference')).toEqual([]);
  });

  it('stops everything with the link alone; an older link carries no message', async () => {
    const ops = mount(LINK);
    await stopEverything();
    await screen.findByTestId('opt-out-reason');
    expect(ops.callsTo('UnsubscribeAllByToken').map((call) => call.variables)).toEqual([{ ...TOKEN, ref: null }]);
  });

  it('keeps the message when a campaign’s unsigned link sends them to sign in', async () => {
    mount('/unsubscribe?r=campaign%3Adiwali');
    const signIn = await screen.findByTestId('mail-preference-page-sign-in-button');
    expect(signIn).toHaveAttribute('href', '/account/mail-preference?r=campaign%3Adiwali');
  });

  it('sends a link with nothing on it to the plain page', async () => {
    mount('/unsubscribe');
    expect(await screen.findByTestId('mail-preference-page-sign-in-button')).toHaveAttribute('href', '/account/mail-preference');
  });

  it('offers the same way in when the server refuses the signature', async () => {
    mount(`${LINK}&r=campaign%3Adiwali`, { MailPreferencesByToken: failing });
    expect(await screen.findByTestId('mail-preference-page-invalid-link-alert')).toBeInTheDocument();
    expect(screen.getByTestId('mail-preference-page-sign-in-button')).toHaveAttribute(
      'href',
      '/account/mail-preference?r=campaign%3Adiwali',
    );
  });
});
