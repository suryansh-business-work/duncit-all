import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking, Share } from 'react-native';

import { useLeadEvents } from '@/features/wa-leads/leadEvents';
import * as docs from '@/graphql/userLeads';
import * as ops from '@/graphql/waOps';
import { dialNumber } from '@/services/dialer';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { UserLeadDetailScreen } from '../user-leads/UserLeadDetailScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/dialer', () => ({
  dialNumber: jest.fn(async () => 'called'),
  whatsappUrl: (n: string) => `https://wa.me/${n}`,
}));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { id: 'u1' } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** One WhatsApp lead: overview, messages, AI insight and edit. */

const request = gqlRequest as jest.Mock;
const lead = (o: Record<string, unknown> = {}) => ({
  id: 'u1',
  phone: '919811000001',
  name: 'Asha',
  push_name: 'asha_r',
  source_account: '919800000000',
  imported_at: '2026-11-20T10:00:00.000Z',
  is_business: true,
  is_my_contact: false,
  is_group_admin: true,
  country: 'India',
  city: 'Pune',
  area: null,
  state: null,
  user_type: 'Parent',
  language: 'Hindi',
  tags: ['VIP'],
  ai_tags: ['runner'],
  ai_summary: 'Likes running.',
  ai_confidence: 0.82,
  ai_tagged_at: '2026-11-21T10:00:00.000Z',
  stage: 'REPLIED',
  notes: 'Call in the evening',
  list_ids: ['l1'],
  do_not_campaign: false,
  do_not_campaign_reason: null,
  do_not_campaign_at: null,
  do_not_campaign_by: null,
  opted_out_at: null,
  number_status: 'ON_WHATSAPP',
  number_checked_at: null,
  is_duncit_user: false,
  messages_sent: 2,
  messages_received: 1,
  group_messages: 5,
  last_sent_at: null,
  last_received_at: null,
  last_message_at: null,
  last_message_text: 'Sounds good',
  has_replied: true,
  source_communities: [{ jid: 'c1', name: 'Pune Runners' }],
  source_groups: [],
  duncit_user: null,
  ...o,
});
let current: ReturnType<typeof lead> | null;
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const opened = () => screen.findByTestId('wa-overview');

beforeEach(() => {
  jest.clearAllMocks();
  current = lead();
  answers = new Map<unknown, Handler>([
    [docs.CrmAppUserLeadDocument, () => ({ waUserLead: current })],
    [ops.CrmAppWaMessagesDocument, () => ({ waMessages: { total: 0, items: [] } })],
    [ops.CrmAppWaProfilePictureDocument, () => ({ waProfilePicture: null })],
    [
      ops.CrmAppWaLeadListsDocument,
      () => ({
        waLeadLists: [
          { id: 'l1', name: 'Campaign', kind: 'MANUAL', filter: null },
          { id: 'l2', name: 'VIPs', kind: 'MANUAL', filter: null },
        ],
      }),
    ],
    [
      docs.CrmAppUserLeadFacetsDocument,
      () => ({
        waLeadFacets: {
          cities: [{ value: 'Lucknow', label: 'Lucknow', count: 1 }],
          areas: [],
          states: [],
          countries: [],
          user_types: [],
          languages: [],
          tags: [],
          groups: [],
          communities: [],
          stages: [],
        },
      }),
    ],
    [docs.CrmAppUpdateUserLeadDocument, () => ({ waUpdateUserLead: { id: 'u1' } })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('UserLeadDetailScreen — overview', () => {
  it('shows who they are, where from, what AI read, and calls or WhatsApps them', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    expect(screen.getByRole('heading', { name: 'Asha' })).toBeOnTheScreen();
    expect(screen.getByText('Business account')).toBeOnTheScreen();
    expect(screen.getByText('Group admin')).toBeOnTheScreen();
    expect(screen.queryByText('Saved contact')).toBeNull();
    expect(screen.getByText('+919800000000')).toBeOnTheScreen();
    expect(screen.getByText('runner (Set by AI)')).toBeOnTheScreen();
    expect(screen.getByText(/82% sure, read on/)).toBeOnTheScreen();
    expect(screen.getByText('Call in the evening')).toBeOnTheScreen();
    expect(screen.getByText('Communities (1)')).toBeOnTheScreen();
    expect(screen.getByText('Pune Runners')).toBeOnTheScreen();
    expect(screen.getByText('None')).toBeOnTheScreen();
    expect(screen.getByTestId('duncit-user-none')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-opted-out')).toBeNull();
    fireEvent.press(screen.getByTestId('user-lead-call'));
    expect(dialNumber).toHaveBeenCalledWith('+919811000001');
    fireEvent.press(screen.getByTestId('user-lead-whatsapp'));
    expect(openURL).toHaveBeenCalledWith('https://wa.me/919811000001');
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'WhatsApp Lead' });
  });

  it('warns about someone who asked to stop, uses Duncit, or is left out of campaigns', async () => {
    current = lead({
      opted_out_at: '2026-11-25T10:00:00.000Z',
      do_not_campaign: true,
      do_not_campaign_reason: 'Complained',
      do_not_campaign_by: 'Ravi',
      do_not_campaign_at: '2026-11-26T10:00:00.000Z',
      ai_summary: null,
      ai_tagged_at: null,
      notes: null,
      duncit_user: {
        user_id: 'd1',
        full_name: null,
        email: null,
        phone: null,
        profile_photo: null,
      },
    });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    expect(screen.getByTestId('wa-opted-out')).toHaveTextContent(
      /asked not to be messaged on .* Only a new message from them lifts this/,
    );
    expect(screen.getByTestId('wa-already-duncit')).toHaveTextContent(/Asha already uses Duncit/);
    expect(screen.getByTestId('wa-no-campaign')).toHaveTextContent(
      /Left out of campaigns by Ravi on .* Complained/,
    );
    expect(screen.getByText('Duncit user uses Duncit')).toBeOnTheScreen();
    expect(screen.getByText('No email or phone on the account')).toBeOnTheScreen();
    expect(screen.getByText(/AI has not read this lead yet/)).toBeOnTheScreen();
  });

  it('says what is not known: the account, a reply, and who left them out when', async () => {
    current = lead({ source_account: null, has_replied: false, do_not_campaign: true });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    expect(screen.getByTestId('wa-no-campaign')).toHaveTextContent(
      /Left out of campaigns by Unknown on Unknown\.$/,
    );
    expect(screen.queryByText('+919800000000')).toBeNull();
    expect(screen.getByText('No')).toBeOnTheScreen();
    expect(screen.queryByText('Yes')).toBeNull();
  });

  it('checks the number and reads the lead again, or says why it could not', async () => {
    current = lead({ number_status: 'UNKNOWN' });
    answers.set(docs.CrmAppCheckUserLeadNumberDocument, () => {
      current = lead({ number_status: 'NOT_ON_WHATSAPP' });
      return { waCheckNumber: { id: 'u1' } };
    });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    expect(screen.getByTestId('wa-number-status')).toHaveTextContent('Not checked');
    await press('wa-number-check');
    await waitFor(() =>
      expect(screen.getByTestId('wa-number-status')).toHaveTextContent('Not on WhatsApp'),
    );
    answers.set(docs.CrmAppCheckUserLeadNumberDocument, () => {
      throw new Error('Not connected');
    });
    await press('wa-number-check');
    expect(await screen.findByTestId('wa-number-error')).toHaveTextContent(/Not connected/);
  });

  it('deletes after a confirm and goes back, or keeps the dialog with the reason', async () => {
    const { deletions } = useLeadEvents.getState();
    answers.set(docs.CrmAppDeleteUserLeadDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-delete');
    expect(screen.getByText('Delete this lead?')).toBeOnTheScreen();
    await press('user-lead-delete-dialog-confirm');
    expect(screen.getByTestId('user-lead-delete-dialog-error')).toHaveTextContent('offline');
    expect(mockNav.goBack).not.toHaveBeenCalled();
    answers.set(docs.CrmAppDeleteUserLeadDocument, () => ({ waDeleteUserLead: true }));
    await press('user-lead-delete-dialog-confirm');
    expect(callsTo(docs.CrmAppDeleteUserLeadDocument).at(-1)?.[1]).toEqual({ id: 'u1' });
    expect(mockNav.goBack).toHaveBeenCalled();
    // Only the delete that worked is told to the list.
    expect(useLeadEvents.getState().deletions).toBe(deletions + 1);
  });

  it('keeps the lead when the delete is cancelled', async () => {
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-delete');
    expect(screen.getByTestId('user-lead-delete-dialog')).toBeOnTheScreen();
    await press('user-lead-delete-dialog-cancel');
    expect(screen.queryByTestId('user-lead-delete-dialog')).toBeNull();
    expect(callsTo(docs.CrmAppDeleteUserLeadDocument)).toHaveLength(0);
    expect(mockNav.goBack).not.toHaveBeenCalled();
  });

  it('says so when the lead is gone, and retries a failed read', async () => {
    current = null;
    const { unmount } = renderWithTheme(<UserLeadDetailScreen />);
    expect(await screen.findByText('Lead not found.')).toBeOnTheScreen();
    unmount();
    answers.set(docs.CrmAppUserLeadDocument, () => {
      throw new Error('offline');
    });
    renderWithTheme(<UserLeadDetailScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
  });
});

describe('UserLeadDetailScreen — messages and insight', () => {
  it('turns the composer off for someone who opted out', async () => {
    current = lead({ opted_out_at: '2026-11-25T10:00:00.000Z' });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-tab-messages');
    expect(await screen.findByTestId('wa-chat-blocked')).toHaveTextContent(
      'You cannot write to this person: Asked not to be messaged',
    );
  });

  it('reads the messages with AI, shares the reply, and takes it into the composer', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    answers.set(docs.CrmAppUserLeadInsightDocument, () => ({
      waAiLeadInsight: {
        summary: 'Wants to run on Sundays.',
        intent: '',
        next_step: 'Invite to the Sunday pod',
        suggested_reply: 'Hi Asha, join us Sunday?',
      },
    }));
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-tab-insight');
    expect(screen.getByText('No insight yet')).toBeOnTheScreen();
    await press('wa-insight-ask');
    expect(callsTo(docs.CrmAppUserLeadInsightDocument)[0]?.[1]).toEqual({ id: 'u1' });
    expect(await screen.findByText('Wants to run on Sundays.')).toBeOnTheScreen();
    expect(screen.getByText('None')).toBeOnTheScreen();
    expect(screen.getByText('Read again')).toBeOnTheScreen();
    await press('wa-insight-copy');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Hi Asha, join us Sunday?');
    expect(screen.getByTestId('wa-insight-copied')).toHaveTextContent(/Reply copied/);
    (Clipboard.setStringAsync as jest.Mock).mockRejectedValueOnce(new Error('denied'));
    await press('wa-insight-copy');
    expect(screen.getByTestId('wa-insight-copied')).toHaveTextContent(
      /The reply could not be copied\./,
    );
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
    await press('wa-insight-copy');
    expect(screen.getByText('The reply could not be copied.')).toBeOnTheScreen();
    await press('wa-insight-share');
    expect(share).toHaveBeenCalledWith({ message: 'Hi Asha, join us Sunday?' });
    await press('wa-insight-use');
    expect(await screen.findByDisplayValue('Hi Asha, join us Sunday?')).toBeOnTheScreen();
    // Kept while the lead is open.
    await press('user-lead-tab-insight');
    expect(screen.getByText('Invite to the Sunday pod')).toBeOnTheScreen();
  });

  it('says why AI could not read them', async () => {
    answers.set(docs.CrmAppUserLeadInsightDocument, () => {
      throw new Error('No messages to read');
    });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-tab-insight');
    await press('wa-insight-ask');
    expect(await screen.findByTestId('wa-insight-error')).toHaveTextContent(/No messages to read/);
    expect(screen.queryByTestId('wa-insight-use')).toBeNull();
  });
});

describe('UserLeadDetailScreen — edit', () => {
  it('saves every field, with the campaign flag and its reason', async () => {
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-edit');
    expect(await screen.findByTestId('wa-lead-edit-form')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-edit-reason')).toBeNull();
    fireEvent.changeText(screen.getByTestId('wa-edit-name'), ' Asha Rao ');
    fireEvent.press(screen.getByTestId('wa-edit-stage-INTERESTED'));
    fireEvent.changeText(screen.getByTestId('wa-edit-city'), 'luck');
    fireEvent.press(await screen.findByTestId('wa-edit-city-option-Lucknow'));
    fireEvent.press(screen.getByTestId('wa-edit-lists-l2'));
    fireEvent.press(screen.getByTestId('wa-edit-tags-picked-VIP'));
    fireEvent.press(screen.getByTestId('wa-edit-exclude'));
    fireEvent.changeText(screen.getByTestId('wa-edit-reason'), 'Asked by phone');
    await press('wa-edit-save');
    expect(callsTo(docs.CrmAppUpdateUserLeadDocument)[0]?.[1]).toEqual({
      id: 'u1',
      input: {
        name: 'Asha Rao',
        city: 'Lucknow',
        area: '',
        state: '',
        user_type: 'Parent',
        language: 'Hindi',
        stage: 'INTERESTED',
        tags: [],
        notes: 'Call in the evening',
        list_ids: ['l1', 'l2'],
        do_not_campaign: true,
        do_not_campaign_reason: 'Asked by phone',
      },
    });
    expect(await screen.findByTestId('wa-edit-saved')).toHaveTextContent(/Lead saved/);
    expect(callsTo(docs.CrmAppUserLeadDocument)).toHaveLength(2);
  });

  it('refuses text that is too long, shows the server’s refusal, and opens the number form', async () => {
    answers.set(docs.CrmAppUpdateUserLeadDocument, () => {
      throw new Error('No permission');
    });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-tab-edit');
    fireEvent.changeText(await screen.findByTestId('wa-edit-area'), 'x'.repeat(121));
    await press('wa-edit-save');
    expect(await screen.findByTestId('wa-edit-area-error')).toHaveTextContent('This is too long.');
    expect(callsTo(docs.CrmAppUpdateUserLeadDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('wa-edit-area'), 'Baner');
    await press('wa-edit-save');
    expect(await screen.findByTestId('wa-edit-error')).toHaveTextContent('No permission');
    await press('wa-edit-number');
    expect(mockNav.navigate).toHaveBeenCalledWith('UserLeadEditor', { id: 'u1' });
  });

  it('never empties the lists when they could not be read', async () => {
    answers.set(ops.CrmAppWaLeadListsDocument, () => {
      throw new Error('lists down');
    });
    renderWithTheme(<UserLeadDetailScreen />);
    await opened();
    await press('user-lead-tab-edit');
    expect(await screen.findByText('lists down')).toBeOnTheScreen();
    expect(screen.getByText('No manual list yet. Create one in the Lists tab.')).toBeOnTheScreen();
    await press('wa-edit-save');
    expect(callsTo(docs.CrmAppUpdateUserLeadDocument)[0]?.[1].input).not.toHaveProperty('list_ids');
  });
});
