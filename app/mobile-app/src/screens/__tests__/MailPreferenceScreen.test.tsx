/** Mail Preference on the phone: the reason asked under an opt-out that is already saved. */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import {
  MobileMailPreferencesDocument,
  MobileNoteMailOptOutReasonDocument,
  MobileSetAllMailPreferencesDocument,
  MobileSetMailPreferenceDocument,
} from '@/graphql/mail-preference';
import { MailPreferenceScreen } from '@/screens/MailPreferenceScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
}));
// The sign-in codes card reads another sheet and is not this screen's subject.
jest.mock('@/components/comm-preference/AuthMessagesCard', () => ({
  AuthMessagesCard: () => null,
}));

// The add-and-prove sheet has its own tests; here only that saving it re-reads the screen.
jest.mock('@/components/contact-change/AddContactButton', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    AddContactButton: (props: { testID: string; channel: string; onAdded: () => void }) => (
      <Text testID={props.testID} onPress={props.onAdded}>
        {props.channel}
      </Text>
    ),
  };
});

const mockRequest = graphqlRequest as jest.Mock;
const signedInAs = (email: string | null) =>
  useMeStore.setState({ data: { me: { email } } as never });

const sheet = (marketing = true) => ({
  email: 'asha@example.com',
  updated_at: null,
  categories: [
    { category: 'marketing', required: false, enabled: marketing },
    { category: 'billing', required: true, enabled: true },
  ],
});

/** Answers each document; a test overrides the one it is about. */
const answers = (over = new Map<unknown, () => Promise<unknown>>()) => {
  const base = new Map<unknown, () => Promise<unknown>>([
    [MobileMailPreferencesDocument, async () => ({ myMailPreferences: sheet() })],
    [MobileSetMailPreferenceDocument, async () => ({ setMyMailPreference: sheet(false) })],
    [MobileSetAllMailPreferencesDocument, async () => ({ setAllMyMailPreferences: sheet(false) })],
    [MobileNoteMailOptOutReasonDocument, async () => ({ noteMyMailOptOutReason: true })],
    ...over,
  ]);
  mockRequest.mockImplementation((document: unknown) => {
    const answer = base.get(document);
    return answer ? answer() : Promise.reject(new Error('unexpected request'));
  });
};
const offline = async () => {
  throw new Error('offline');
};
const callsTo = (document: unknown) =>
  mockRequest.mock.calls.filter(([sent]) => sent === document).map(([, variables]) => variables);

const switchMarketing = async (enabled: boolean) => {
  const toggle = await screen.findByTestId('mail-preference-switch-marketing');
  await act(async () => {
    fireEvent(toggle, 'valueChange', enabled);
  });
};
const press = async (testID: string) => {
  const target = await screen.findByTestId(testID);
  await act(async () => {
    fireEvent.press(target);
  });
};

beforeEach(() => {
  mockRequest.mockReset();
  answers();
  useMeStore.setState({ data: null as never });
});

describe('MailPreferenceScreen', () => {
  it('offers to add an email to a number-only account, and reads again once it is added', async () => {
    answers(new Map([[MobileMailPreferencesDocument, offline]]));
    signedInAs(null);
    renderWithProviders(<MailPreferenceScreen />);

    const add = await screen.findByTestId('mail-preference-add-email');
    expect(add).toHaveTextContent('EMAIL');
    expect(screen.queryByTestId('mail-preference-error')).toBeNull();

    answers();
    signedInAs('asha@example.com');
    await act(async () => {
      fireEvent.press(add);
    });
    expect(await screen.findByTestId('mail-preference-switch-marketing')).toBeTruthy();
    expect(callsTo(MobileMailPreferencesDocument)).toHaveLength(2);
  });

  it('asks why once a switch is saved off, and sends the answer', async () => {
    renderWithProviders(<MailPreferenceScreen />);
    await screen.findByTestId('mail-preference-switch-marketing');
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();

    await switchMarketing(false);
    expect(screen.getByTestId('opt-out-reason')).toBeOnTheScreen();
    expect(callsTo(MobileSetMailPreferenceDocument)).toEqual([
      { category: 'marketing', enabled: false },
    ]);

    await press('opt-out-reason-TOO_MANY');
    expect(screen.getByTestId('opt-out-reason-thanks')).toBeOnTheScreen();
    expect(callsTo(MobileNoteMailOptOutReasonDocument)).toEqual([{ reason: 'TOO_MANY' }]);
  });

  it('asks why after everything is stopped, which is confirmed first', async () => {
    renderWithProviders(<MailPreferenceScreen />);
    await press('mail-preference-bulk');
    expect(callsTo(MobileSetAllMailPreferencesDocument)).toEqual([]);
    await press('mail-preference-confirm-confirm');
    expect(callsTo(MobileSetAllMailPreferencesDocument)).toEqual([{ enabled: false }]);
    expect(screen.getByTestId('opt-out-reason')).toBeOnTheScreen();
  });

  it('asks nothing when everything is switched back on', async () => {
    answers(
      new Map([[MobileMailPreferencesDocument, async () => ({ myMailPreferences: sheet(false) })]]),
    );
    renderWithProviders(<MailPreferenceScreen />);
    await press('mail-preference-bulk');
    await waitFor(() =>
      expect(callsTo(MobileSetAllMailPreferencesDocument)).toEqual([{ enabled: true }]),
    );
    expect(screen.getByTestId('mail-preference-saved')).toBeOnTheScreen();
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });

  it('asks nothing about a change that did not save', async () => {
    answers(new Map([[MobileSetMailPreferenceDocument, offline]]));
    renderWithProviders(<MailPreferenceScreen />);
    await switchMarketing(false);
    expect(screen.getByTestId('mail-preference-save-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });

  it('is put away by Skip without telling the server anything', async () => {
    renderWithProviders(<MailPreferenceScreen />);
    await switchMarketing(false);
    await press('opt-out-reason-skip');
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
    expect(callsTo(MobileNoteMailOptOutReasonDocument)).toEqual([]);
  });

  it('says the reason did not save, and leaves the opt-out as it was', async () => {
    answers(new Map([[MobileNoteMailOptOutReasonDocument, offline]]));
    renderWithProviders(<MailPreferenceScreen />);
    await switchMarketing(false);
    await press('opt-out-reason-OTHER');
    expect(screen.getByTestId('opt-out-reason-failed')).toBeOnTheScreen();
    expect(screen.queryByTestId('mail-preference-save-error')).toBeNull();
    expect(screen.getByTestId('mail-preference-switch-marketing').props.value).toBe(false);
  });

  it('asks nothing when the sheet itself did not load', async () => {
    answers(new Map([[MobileMailPreferencesDocument, offline]]));
    renderWithProviders(<MailPreferenceScreen />);
    expect(await screen.findByTestId('mail-preference-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });
});
