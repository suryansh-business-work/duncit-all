import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as docs from '@/graphql/whatsappGenerator';
import * as ops from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { WaContactScreen } from '../whatsapp-generator/contact/WaContactScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { id: 'u1' } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** One extracted person: their facts, the lead they are or can become, and their messages. */

const request = gqlRequest as jest.Mock;
const groups = Array.from({ length: 14 }, (_, i) => ({
  jid: `g${i}`,
  name: i === 1 ? '' : `Group ${i}`,
  community_name: i === 2 ? 'Duncit Lucknow' : null,
  is_admin: i === 0,
}));
const CONTACT = {
  id: 'u1',
  phone: '919000000001',
  name: 'Ravi',
  display_name: 'Ravi Kumar',
  push_name: 'ravi_k',
  short_name: null,
  verified_name: null,
  country: 'India',
  source_account: '919812345678',
  groups,
  communities: [],
  admin_of: 1,
  messages_count: 4,
  last_message_at: '2026-11-21T10:00:00.000Z',
  last_message_text: 'See you Sunday',
  is_business: false,
  is_my_contact: true,
  is_blocked: false,
  is_lead: true,
  extracted_at: '2026-11-21T10:00:00.000Z',
  duncit_user: {
    user_id: 'd1',
    full_name: 'Ravi K',
    email: 'ravi@example.com',
    phone: null,
    profile_photo: 'https://cdn.duncit.com/r.jpg',
  },
};
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));

beforeEach(() => {
  jest.clearAllMocks();
  answers = new Map<unknown, Handler>([
    [docs.CrmAppWhatsappContactDocument, () => ({ waContact: CONTACT })],
    [
      docs.CrmAppWhatsappLeadOfPhoneDocument,
      () => ({
        waUserLeads: {
          items: [
            {
              id: 'lead-1',
              phone: '919000000001',
              opted_out_at: '2026-11-22T10:00:00.000Z',
              last_received_at: '2026-11-21T10:00:00.000Z',
            },
          ],
        },
      }),
    ],
    [
      ops.CrmAppWaProfilePictureDocument,
      () => ({ waProfilePicture: 'https://pps.whatsapp.net/x' }),
    ],
    [ops.CrmAppWaMessagesDocument, () => ({ waMessages: { total: 0, items: [] } })],
    [ops.CrmAppWaLeadListsDocument, () => ({ waLeadLists: [] })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('WaContactScreen', () => {
  it('shows every fact, the Duncit account, all groups, and opens the lead', async () => {
    renderWithTheme(<WaContactScreen />);
    expect(await screen.findByRole('heading', { name: 'Ravi Kumar' })).toBeOnTheScreen();
    await waitFor(() =>
      expect(mockNav.setOptions).toHaveBeenLastCalledWith({ title: 'Ravi Kumar' }),
    );
    expect(await screen.findByTestId('wa-photo')).toHaveProp(
      'accessibilityLabel',
      'Profile picture of Ravi Kumar',
    );
    expect(screen.getByText('Ravi K uses Duncit')).toBeOnTheScreen();
    expect(screen.getByText('ravi@example.com')).toBeOnTheScreen();
    expect(screen.getByText('Personal account, Saved contact, Admin of 1 group')).toBeOnTheScreen();
    expect(screen.getByText('+919812345678')).toBeOnTheScreen();
    expect(screen.getByText('In 14 groups')).toBeOnTheScreen();
    expect(screen.getByText('Group 0 (Admin)')).toBeOnTheScreen();
    // A group of a community names both.
    expect(screen.getByText('Group 2 · Community: Duncit Lucknow')).toBeOnTheScreen();
    expect(screen.queryByText('Group 13')).toBeNull();
    fireEvent.press(screen.getByText('+2 more'));
    expect(screen.getByText('Group 13')).toBeOnTheScreen();
    expect(screen.getByText('Show fewer')).toBeOnTheScreen();
    expect(screen.getByText('None')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappLeadOfPhoneDocument)[0]?.[1]).toEqual({
      input: {
        page: 1,
        page_size: 1,
        filters: [{ field: 'phone', op: 'eq', value: '919000000001' }],
      },
    });
    fireEvent.press(await screen.findByTestId('wa-contact-open-lead'));
    expect(mockNav.navigate).toHaveBeenCalledWith('UserLeadDetail', { id: 'lead-1' });
  });

  it('turns the composer off for someone who asked to stop', async () => {
    renderWithTheme(<WaContactScreen />);
    await screen.findByTestId('wa-contact-open-lead');
    await press('wa-contact-tab-messages');
    expect(await screen.findByTestId('wa-chat-blocked')).toHaveTextContent(
      /They asked not to be messaged/,
    );
    expect(screen.getByTestId('wa-message-send')).toBeDisabled();
    await press('wa-contact-tab-facts');
    expect(screen.getByText('In 14 groups')).toBeOnTheScreen();
  });

  it('adds someone who is not a lead, and reads them again', async () => {
    answers.set(docs.CrmAppWhatsappContactDocument, () => ({
      waContact: { ...CONTACT, is_lead: false, duncit_user: null },
    }));
    answers.set(docs.CrmAppWhatsappAddToLeadsDocument, () => ({
      waAddContactsToLeads: { added: 1, already_leads: 0, skipped_hidden: 0, skipped_invalid: 1 },
    }));
    renderWithTheme(<WaContactScreen />);
    expect(await screen.findByTestId('duncit-user-none')).toBeOnTheScreen();
    await press('wa-contact-add');
    await press('wa-add-submit');
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)[0]?.[1]).toEqual({
      input: { selection: { ids: ['u1'] }, tags: [], list_id: null },
    });
    expect(await screen.findByText('1 left out: number not valid')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappContactDocument)).toHaveLength(2);
    // Not a lead yet when first read, so there is no lead to look up.
    expect(callsTo(docs.CrmAppWhatsappLeadOfPhoneDocument)).toHaveLength(0);
  });

  it('shows only what is known of someone who never wrote', async () => {
    answers.set(docs.CrmAppWhatsappContactDocument, () => ({
      waContact: {
        ...CONTACT,
        is_business: true,
        is_my_contact: false,
        is_blocked: true,
        admin_of: 0,
        last_message_at: null,
        source_account: null,
      },
    }));
    renderWithTheme(<WaContactScreen />);
    expect(await screen.findByText('Business account, Blocked')).toBeOnTheScreen();
    expect(screen.queryByText(/See you Sunday/)).toBeNull();
    expect(screen.queryByText('+919812345678')).toBeNull();
  });

  it('adds nobody when the sheet is closed', async () => {
    answers.set(docs.CrmAppWhatsappContactDocument, () => ({
      waContact: { ...CONTACT, is_lead: false },
    }));
    renderWithTheme(<WaContactScreen />);
    await screen.findByTestId('wa-contact-add');
    await press('wa-contact-add');
    expect(screen.getByTestId('wa-add-sheet')).toBeOnTheScreen();
    await press('wa-add-sheet-close');
    expect(screen.queryByTestId('wa-add-sheet')).toBeNull();
    expect(callsTo(docs.CrmAppWhatsappAddToLeadsDocument)).toHaveLength(0);
  });

  it('says when the lead of the number is gone', async () => {
    answers.set(docs.CrmAppWhatsappLeadOfPhoneDocument, () => ({ waUserLeads: { items: [] } }));
    renderWithTheme(<WaContactScreen />);
    expect(
      await screen.findByText('The lead was not found. It may have been deleted.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-contact-open-lead')).toBeNull();
  });

  it('explains a hidden number: no lead, no messages', async () => {
    answers.set(docs.CrmAppWhatsappContactDocument, () => ({
      waContact: { ...CONTACT, phone: '', display_name: '', name: '', push_name: null },
    }));
    renderWithTheme(<WaContactScreen />);
    expect(await screen.findByTestId('wa-contact-hidden')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-contact-tab-messages')).toBeNull();
    expect(callsTo(ops.CrmAppWaProfilePictureDocument)).toHaveLength(0);
  });

  it('says so when the contact is gone, and retries a failed read', async () => {
    answers.set(docs.CrmAppWhatsappContactDocument, () => ({ waContact: null }));
    const { unmount } = renderWithTheme(<WaContactScreen />);
    expect(await screen.findByText('This contact is no longer here.')).toBeOnTheScreen();
    unmount();
    answers.set(docs.CrmAppWhatsappContactDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<WaContactScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    answers.set(docs.CrmAppWhatsappContactDocument, () => ({ waContact: CONTACT }));
    await press('state-retry');
    expect(await screen.findByText('In 14 groups')).toBeOnTheScreen();
  });
});
