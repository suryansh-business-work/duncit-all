import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import * as docs from '@/graphql/profile';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LoginActivityTab } from '../profile/LoginActivityTab';
import { NotificationsTab } from '../profile/NotificationsTab';

/** Profile › Login activity and › Notifications, as the portal's profile page shows them. */
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };

type Answer = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Answer>;
const serve = (doc: unknown, answer: Answer) => answers.set(doc, answer);
const fail =
  (message: string): Answer =>
  () => {
    throw new Error(message);
  };
const varsOf = (doc: unknown) =>
  request.mock.calls.filter(([d]) => d === doc).map(([, vars]) => vars);

beforeEach(() => {
  jest.clearAllMocks();
  answers = new Map();
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected request');
    return answer(vars);
  });
});

describe('Login activity', () => {
  const entry = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    signed_in_at: '2026-11-30T08:30:00.000Z',
    provider: 'EMAIL',
    ip: '10.0.0.1',
    city: 'Lucknow',
    region: 'UP',
    country: 'IN',
    browser: 'Chrome',
    os: 'Windows',
    device_type: 'DESKTOP',
    surface: 'PORTAL',
    origin_host: 'crm.duncit.com',
    ...over,
  });
  const account = (over: Record<string, unknown> = {}) => ({
    has_password: true,
    last_login_at: '2026-11-30T08:30:00.000Z',
    last_login_provider: 'OTP',
    two_factor_enabled: false,
    google: { google_email: 'asha@gmail.com' },
    ...over,
  });
  const show = (entries: unknown[], over: Record<string, unknown> = {}) => {
    serve(docs.CrmAppMyConnectedAccountsDocument, () => ({ myConnectedAccounts: account(over) }));
    serve(docs.CrmAppMyLoginActivityDocument, () => ({
      myLoginActivity: { retention_days: 90, entries },
    }));
    renderWithTheme(<LoginActivityTab />);
  };

  it('says when and how the last sign-in was, and each one with its place and device', async () => {
    show([
      entry('a'),
      entry('b', {
        provider: 'GOOGLE',
        city: null,
        region: null,
        country: null,
        ip: null,
        origin_host: null,
        surface: 'NATIVE',
        browser: null,
        os: 'Android',
        device_type: 'MOBILE',
      }),
    ]);
    expect(await screen.findByTestId('profile-last-sign-in', {}, WAIT)).toHaveTextContent(
      /Last signed in .* · with a one-time code/,
    );
    expect(screen.getByTestId('profile-google-link')).toHaveTextContent(
      'Google account linked: asha@gmail.com',
    );
    expect(screen.getByText(/in the last 90 days/)).toBeOnTheScreen();
    const first = screen.getByTestId('login-activity-a');
    expect(first).toHaveTextContent(/Method: Password/);
    expect(first).toHaveTextContent(/Location: Lucknow, UP, IN/);
    expect(first).toHaveTextContent(/Device: Chrome on Windows · Computer/);
    expect(first).toHaveTextContent(/Signed in on: crm\.duncit\.com/);
    expect(first).toHaveTextContent(/IP address: 10\.0\.0\.1/);
    const second = screen.getByTestId('login-activity-b');
    expect(second).toHaveTextContent(/Location: Unknown/);
    expect(second).toHaveTextContent(/Device: Android · Phone/);
    expect(second).toHaveTextContent(/Signed in on: Duncit app/);
    expect(second).toHaveTextContent(/IP address: Unknown/);
  });

  it('says when there was no sign-in and no Google account', async () => {
    show([], { last_login_at: null, last_login_provider: null, google: null });
    expect(await screen.findByText('No sign-in recorded yet.', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByTestId('profile-google-link')).toHaveTextContent(/No Google account linked/);
    expect(screen.getByText('No sign-ins recorded yet.')).toBeOnTheScreen();
  });

  it('leaves the method out when it is not known', async () => {
    show([], { last_login_provider: null });
    const line = await screen.findByTestId('profile-last-sign-in', {}, WAIT);
    expect(line).toHaveTextContent(/^Last signed in/);
    expect(line).not.toHaveTextContent(/ with /);
  });

  it('finds a sign-in by place, device or address', async () => {
    show([entry('a'), entry('b', { city: 'Delhi', ip: '10.9.9.9' })]);
    await screen.findByTestId('login-activity-a', {}, WAIT);
    fireEvent.changeText(screen.getByTestId('login-activity-search'), 'delhi');
    expect(screen.queryByTestId('login-activity-a')).toBeNull();
    expect(screen.getByTestId('login-activity-b')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('login-activity-search'), '10.0.0');
    expect(screen.getByTestId('login-activity-a')).toBeOnTheScreen();
    expect(screen.queryByTestId('login-activity-b')).toBeNull();
  });

  it('shows twenty at a time', async () => {
    show(Array.from({ length: 25 }, (_, i) => entry(`e${i}`)));
    await screen.findByTestId('login-activity-e19', {}, WAIT);
    expect(screen.queryByTestId('login-activity-e20')).toBeNull();
    fireEvent.press(screen.getByTestId('login-activity-more'));
    expect(screen.getByTestId('login-activity-e24')).toBeOnTheScreen();
    expect(screen.queryByTestId('login-activity-more')).toBeNull();
  });

  it('says when either part could not be read, and reads both again', async () => {
    serve(docs.CrmAppMyConnectedAccountsDocument, () => ({ myConnectedAccounts: account() }));
    serve(docs.CrmAppMyLoginActivityDocument, fail('offline'));
    renderWithTheme(<LoginActivityTab />);
    expect(
      await screen.findByText('Could not load your login activity.', {}, WAIT),
    ).toBeOnTheScreen();
    serve(docs.CrmAppMyLoginActivityDocument, () => ({
      myLoginActivity: { retention_days: 90, entries: [] },
    }));
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('profile-login-history', {}, WAIT)).toBeOnTheScreen();
  });
});

describe('Notifications', () => {
  const mail = (marketing: boolean) => ({
    email: 'asha@duncit.com',
    categories: [
      { category: 'marketing', required: false, enabled: marketing },
      { category: 'authentication', required: true, enabled: true },
      { category: 'brand_new', required: false, enabled: true },
    ],
  });
  const whatsapp = (over: Record<string, unknown> = {}) => ({
    destination: '919812345678',
    reachable: true,
    categories: [{ category: 'marketing', required: false, enabled: true }],
    ...over,
  });
  const channel = (name: string, over: Record<string, unknown> = {}) => ({
    channel: name,
    reachable: true,
    destination: name === 'EMAIL' ? 'asha@duncit.com' : '919812345678',
    otp_enabled: true,
    otp_can_disable: true,
    ...over,
  });

  beforeEach(() => {
    serve(docs.CrmAppMyMailPreferencesDocument, () => ({ myMailPreferences: mail(true) }));
    serve(docs.CrmAppMyWhatsappPreferenceDocument, () => ({ myWhatsappPreference: whatsapp() }));
    serve(docs.CrmAppMyCommPreferenceDocument, () => ({
      myCommunicationPreference: {
        channels: [
          channel('EMAIL', { otp_can_disable: false }),
          channel('WHATSAPP'),
          channel('SMS', { reachable: false, destination: '', otp_enabled: false }),
        ],
      },
    }));
  });
  const open = async () => {
    renderWithTheme(<NotificationsTab />);
    await screen.findByTestId('mail-preference-marketing', {}, WAIT);
    await screen.findByTestId('whatsapp-preference-marketing', {}, WAIT);
    await screen.findByTestId('otp-channel-EMAIL', {}, WAIT);
  };

  it('shows each channel’s categories, the required ones locked on', async () => {
    await open();
    expect(screen.getByText('These are the emails we send to asha@duncit.com.')).toBeOnTheScreen();
    expect(screen.getByTestId('mail-preference-marketing-switch')).toBeChecked();
    const locked = screen.getByTestId('mail-preference-authentication-switch');
    expect(locked).toBeChecked();
    expect(locked).toBeDisabled();
    expect(
      within(screen.getByTestId('mail-preference-authentication')).getByText('Always on'),
    ).toBeOnTheScreen();
    // A category this app has no words for yet is still listed, under its own name.
    expect(
      within(screen.getByTestId('mail-preference-brand_new')).getByText('brand_new'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('whatsapp-no-number')).toBeNull();
  });

  it('switches an email category off and keeps what the server answered', async () => {
    serve(docs.CrmAppSetMyMailPreferenceDocument, () => ({ setMyMailPreference: mail(false) }));
    await open();
    fireEvent.press(screen.getByTestId('mail-preference-marketing-switch'));
    expect(
      await within(screen.getByTestId('profile-mail-preferences')).findByText(
        'Preferences updated',
        {},
        WAIT,
      ),
    ).toBeOnTheScreen();
    expect(varsOf(docs.CrmAppSetMyMailPreferenceDocument)).toEqual([
      { category: 'marketing', enabled: false },
    ]);
    expect(screen.getByTestId('mail-preference-marketing-switch')).not.toBeChecked();
    expect(varsOf(docs.CrmAppMyMailPreferencesDocument)).toHaveLength(1);
  });

  it('leaves the switch as it was and says so when it could not be saved', async () => {
    serve(docs.CrmAppSetMyMailPreferenceDocument, fail('boom'));
    await open();
    fireEvent.press(screen.getByTestId('mail-preference-marketing-switch'));
    expect(
      await screen.findByTestId('profile-mail-preferences-save-failed', {}, WAIT),
    ).toHaveTextContent('Could not save that. Please try again.');
    expect(screen.getByTestId('mail-preference-marketing-switch')).toBeChecked();
  });

  it('keeps the WhatsApp switches without a number, and saves one', async () => {
    serve(docs.CrmAppMyWhatsappPreferenceDocument, () => ({
      myWhatsappPreference: whatsapp({ reachable: false, destination: '' }),
    }));
    serve(docs.CrmAppSetMyWhatsappPreferenceDocument, () => ({
      setMyWhatsappPreference: whatsapp({
        reachable: false,
        destination: '',
        categories: [{ category: 'marketing', required: false, enabled: false }],
      }),
    }));
    await open();
    expect(screen.getByTestId('whatsapp-no-number')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('whatsapp-preference-marketing-switch'));
    await waitFor(() =>
      expect(screen.getByTestId('whatsapp-preference-marketing-switch')).not.toBeChecked(),
    );
    expect(varsOf(docs.CrmAppSetMyWhatsappPreferenceDocument)).toEqual([
      { category: 'marketing', enabled: false },
    ]);
  });

  it('locks the last channel that can carry a code and one with no address, and saves another', async () => {
    serve(docs.CrmAppSetMyOtpChannelDocument, () => ({
      setMyOtpChannel: {
        channels: [
          channel('EMAIL', { otp_can_disable: false }),
          channel('WHATSAPP', { otp_enabled: false }),
          channel('SMS', { reachable: false, destination: '', otp_enabled: false }),
        ],
      },
    }));
    await open();
    expect(screen.getByTestId('otp-channel-EMAIL-switch')).toBeDisabled();
    expect(screen.getByTestId('otp-channel-EMAIL')).toHaveTextContent(
      /only channel that can reach you/,
    );
    expect(screen.getByTestId('otp-channel-SMS-switch')).toBeDisabled();
    expect(screen.getByTestId('otp-channel-SMS')).toHaveTextContent(/Add a phone number/);
    expect(screen.getByTestId('otp-channel-WHATSAPP')).toHaveTextContent(/Sent to 919812345678\./);
    fireEvent.press(screen.getByTestId('otp-channel-WHATSAPP-switch'));
    await waitFor(() =>
      expect(screen.getByTestId('otp-channel-WHATSAPP-switch')).not.toBeChecked(),
    );
    expect(varsOf(docs.CrmAppSetMyOtpChannelDocument)).toEqual([
      { channel: 'WHATSAPP', enabled: false },
    ]);
  });

  it('says which card could not be read, and reads it again', async () => {
    serve(docs.CrmAppMyMailPreferencesDocument, fail('offline'));
    serve(docs.CrmAppMyWhatsappPreferenceDocument, fail('offline'));
    serve(docs.CrmAppMyCommPreferenceDocument, fail('offline'));
    renderWithTheme(<NotificationsTab />);
    expect(
      await screen.findByText('Could not load your mail preferences.', {}, WAIT),
    ).toBeOnTheScreen();
    expect(screen.getByText('Could not load your communication preferences.')).toBeOnTheScreen();
    serve(docs.CrmAppMyMailPreferencesDocument, () => ({ myMailPreferences: mail(true) }));
    serve(docs.CrmAppMyWhatsappPreferenceDocument, () => ({ myWhatsappPreference: whatsapp() }));
    serve(docs.CrmAppMyCommPreferenceDocument, () => ({
      myCommunicationPreference: { channels: [channel('EMAIL')] },
    }));
    for (const id of [
      'profile-mail-preferences',
      'profile-whatsapp-preferences',
      'profile-otp-channels',
    ])
      fireEvent.press(within(screen.getByTestId(id)).getByTestId('state-retry'));
    expect(await screen.findByTestId('mail-preference-marketing', {}, WAIT)).toBeOnTheScreen();
    expect(await screen.findByTestId('whatsapp-preference-marketing', {}, WAIT)).toBeOnTheScreen();
    expect(await screen.findByTestId('otp-channel-EMAIL-switch', {}, WAIT)).toBeChecked();
  });
});
