/** WhatsApp Preference on the phone: the reason asked under an opt-out that is already saved. */
import { act, fireEvent, screen } from '@testing-library/react-native';

import {
  MobileNoteWhatsappOptOutReasonDocument,
  MobileSetAllWhatsappPreferencesDocument,
  MobileSetWhatsappPreferenceDocument,
  MobileWhatsappPreferenceDocument,
} from '@/graphql/whatsapp-preference';
import { WhatsAppPreferenceScreen } from '@/screens/WhatsAppPreferenceScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate }),
}));
// The sign-in codes card reads another sheet and is not this screen's subject.
jest.mock('@/components/comm-preference/AuthMessagesCard', () => ({
  AuthMessagesCard: () => null,
}));

const mockRequest = graphqlRequest as jest.Mock;

const sheet = (marketing = true, reachable = true) => ({
  destination: reachable ? '919876543210' : '',
  reachable,
  updated_at: null,
  categories: [
    { category: 'marketing', required: false, enabled: marketing },
    { category: 'billing', required: true, enabled: true },
  ],
});

/** Answers each document; a test overrides the one it is about. */
const answers = (over = new Map<unknown, () => Promise<unknown>>()) => {
  const base = new Map<unknown, () => Promise<unknown>>([
    [MobileWhatsappPreferenceDocument, async () => ({ myWhatsappPreference: sheet() })],
    [MobileSetWhatsappPreferenceDocument, async () => ({ setMyWhatsappPreference: sheet(false) })],
    [
      MobileSetAllWhatsappPreferencesDocument,
      async () => ({ setAllMyWhatsappPreferences: sheet(false) }),
    ],
    [MobileNoteWhatsappOptOutReasonDocument, async () => ({ noteMyWhatsappOptOutReason: true })],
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

const switchOffers = async (enabled: boolean) => {
  const toggle = await screen.findByTestId('whatsapp-preference-switch-marketing');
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
  mockNavigate.mockReset();
  answers();
});

describe('WhatsAppPreferenceScreen', () => {
  it('asks why once a switch is saved off, and sends the answer', async () => {
    renderWithProviders(<WhatsAppPreferenceScreen />);
    await screen.findByTestId('whatsapp-preference-switch-marketing');
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();

    await switchOffers(false);
    expect(callsTo(MobileSetWhatsappPreferenceDocument)).toEqual([
      { category: 'marketing', enabled: false },
    ]);
    await press('opt-out-reason-PRIVACY');
    expect(screen.getByTestId('opt-out-reason-thanks')).toBeOnTheScreen();
    expect(callsTo(MobileNoteWhatsappOptOutReasonDocument)).toEqual([{ reason: 'PRIVACY' }]);
  });

  it('asks why after everything is switched off, which is confirmed first', async () => {
    renderWithProviders(<WhatsAppPreferenceScreen />);
    await press('whatsapp-preference-bulk');
    expect(callsTo(MobileSetAllWhatsappPreferencesDocument)).toEqual([]);
    await press('whatsapp-preference-confirm-confirm');
    expect(callsTo(MobileSetAllWhatsappPreferencesDocument)).toEqual([{ enabled: false }]);
    expect(screen.getByTestId('opt-out-reason')).toBeOnTheScreen();
  });

  it('asks nothing when everything is switched back on', async () => {
    answers(
      new Map([
        [MobileWhatsappPreferenceDocument, async () => ({ myWhatsappPreference: sheet(false) })],
      ]),
    );
    renderWithProviders(<WhatsAppPreferenceScreen />);
    await press('whatsapp-preference-bulk');
    expect(callsTo(MobileSetAllWhatsappPreferencesDocument)).toEqual([{ enabled: true }]);
    expect(screen.getByTestId('whatsapp-preference-saved')).toBeOnTheScreen();
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });

  it('asks nothing about a change that did not save', async () => {
    answers(new Map([[MobileSetWhatsappPreferenceDocument, offline]]));
    renderWithProviders(<WhatsAppPreferenceScreen />);
    await switchOffers(false);
    expect(screen.getByTestId('whatsapp-preference-save-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });

  it('says the reason did not save, and leaves the switch off', async () => {
    answers(new Map([[MobileNoteWhatsappOptOutReasonDocument, offline]]));
    renderWithProviders(<WhatsAppPreferenceScreen />);
    await switchOffers(false);
    await press('opt-out-reason-OTHER');
    expect(screen.getByTestId('opt-out-reason-failed')).toBeOnTheScreen();
    expect(screen.getByTestId('whatsapp-preference-switch-marketing').props.value).toBe(false);
  });

  it('asks nothing of a member with no number, and takes them to add one', async () => {
    answers(
      new Map([
        [
          MobileWhatsappPreferenceDocument,
          async () => ({ myWhatsappPreference: sheet(true, false) }),
        ],
      ]),
    );
    renderWithProviders(<WhatsAppPreferenceScreen />);
    await press('whatsapp-preference-add-number');
    expect(mockNavigate).toHaveBeenCalledWith('Account');
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });

  it('asks nothing when the sheet itself did not load', async () => {
    answers(new Map([[MobileWhatsappPreferenceDocument, offline]]));
    renderWithProviders(<WhatsAppPreferenceScreen />);
    expect(await screen.findByTestId('whatsapp-preference-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('opt-out-reason')).toBeNull();
  });
});
