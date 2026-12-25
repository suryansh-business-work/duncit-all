import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as g from '@/graphql/waGroupAdmin';
import { CrmAppWhatsappAccountsDocument } from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme, waAccount } from '@/test-utils';
import { WaGroupCreateScreen } from '../wa-groups/WaGroupCreateScreen';
import { WaGroupScreen } from '../wa-groups/WaGroupScreen';
import { WaGroupsScreen } from '../wa-groups/WaGroupsScreen';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn() };
let mockParams: Record<string, unknown> = {};
let mockFocus: (() => void) | null = null;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (fn: () => void) => {
    mockFocus = fn;
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]);
  },
}));

/** CRM › Tools › WhatsApp Groups: the portal panel's list, new group and group drawer, on the phone. */

const request = gqlRequest as jest.Mock;
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

const GROUP = {
  id: 'g1',
  group_jid: '120363000000000011@g.us',
  name: 'Sketchers',
  community_name: 'Lucknow',
  members_count: 40,
  is_announce: true,
  is_admin: true,
  description: 'Sundays',
};
const UNNAMED = {
  ...GROUP,
  id: 'g2',
  group_jid: '120363000000000012@g.us',
  name: '',
  community_name: null,
  is_announce: false,
  description: null,
};
const REF = { account_key: 'default', group_jid: GROUP.group_jid };
const SECOND = waAccount({ id: 'b2', phone: '919800000009', name: 'Duncit Pune' });

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus = null;
  answers = new Map<unknown, Handler>([
    [CrmAppWhatsappAccountsDocument, () => ({ waAccounts: [waAccount()] })],
    [g.CrmAppWaAdminGroupsDocument, () => ({ waGroups: { items: [GROUP, UNNAMED], total: 2 } })],
    [g.CrmAppWaGroupHistoryDocument, () => ({ waGroupHistory: [] })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('WaGroupsScreen', () => {
  it('says where to link a number when none is connected', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [waAccount({ status: 'DISCONNECTED' })],
    }));
    renderWithTheme(<WaGroupsScreen />);
    expect(await screen.findByText(/No linked number is connected/)).toBeOnTheScreen();
    expect(callsTo(g.CrmAppWaAdminGroupsDocument)).toHaveLength(0);
  });

  it('lists the groups of the only number, with no picker, and searches on the server', async () => {
    renderWithTheme(<WaGroupsScreen />);
    expect(await screen.findByText('Sketchers')).toBeOnTheScreen();
    expect(screen.getByText('Lucknow · Members: 40 · Only admins post')).toBeOnTheScreen();
    // A group with no name shows its id.
    expect(screen.getByText(UNNAMED.group_jid)).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-groups-account')).toBeNull();
    expect(callsTo(g.CrmAppWaAdminGroupsDocument)[0]?.[1]).toEqual({
      input: { search: null, page: 1, page_size: 25, account: '919812345678' },
    });
    type('wa-groups-search', ' sketch ');
    await waitFor(() =>
      expect(callsTo(g.CrmAppWaAdminGroupsDocument).at(-1)?.[1]).toMatchObject({
        input: { search: 'sketch' },
      }),
    );
  });

  it('opens a group or a new group on the number picked', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({ waAccounts: [waAccount(), SECOND] }));
    renderWithTheme(<WaGroupsScreen />);
    await screen.findByText('Sketchers');
    await press('wa-groups-account');
    await press('wa-groups-account-b2');
    await waitFor(() =>
      expect(callsTo(g.CrmAppWaAdminGroupsDocument).at(-1)?.[1]).toMatchObject({
        input: { account: '919800000009' },
      }),
    );
    await screen.findByText('Sketchers');
    await press('wa-groups-row-g1');
    expect(mockNav.navigate).toHaveBeenCalledWith('WaGroup', { accountKey: 'b2', group: GROUP });
    await press('wa-groups-new');
    expect(mockNav.navigate).toHaveBeenCalledWith('WaGroupCreate', {
      accountKey: 'b2',
      accountLabel: expect.stringContaining('Duncit Pune'),
    });
  });

  it('reads the list again on coming back, not on the first visit', async () => {
    renderWithTheme(<WaGroupsScreen />);
    await screen.findByText('Sketchers');
    expect(callsTo(g.CrmAppWaAdminGroupsDocument)).toHaveLength(1);
    await act(async () => mockFocus?.());
    expect(callsTo(g.CrmAppWaAdminGroupsDocument)).toHaveLength(2);
    // Pulled down, it reads the first page again.
    await act(async () => screen.getByTestId('wa-groups-list').props.onRefresh());
    expect(callsTo(g.CrmAppWaAdminGroupsDocument)).toHaveLength(3);
  });

  it('says when the list cannot be read', async () => {
    answers.set(g.CrmAppWaAdminGroupsDocument, () => {
      throw new Error('Gateway down');
    });
    renderWithTheme(<WaGroupsScreen />);
    expect(await screen.findByText(/Gateway down/)).toBeOnTheScreen();
  });
});

describe('WaGroupCreateScreen', () => {
  beforeEach(() => {
    mockParams = { accountKey: 'default', accountLabel: 'Duncit Sales' };
  });

  it('asks for a name and real numbers, then creates the group and goes back', async () => {
    answers.set(g.CrmAppWaCreateGroupDocument, () => ({
      waCreateGroup: { group_jid: 'x@g.us', name: 'New' },
    }));
    renderWithTheme(<WaGroupCreateScreen />);
    await press('wa-group-create-submit');
    expect(await screen.findAllByText('This is needed.')).toHaveLength(2);
    type('wa-group-create-phones', 'abc');
    await press('wa-group-create-submit');
    expect(
      await screen.findByText('Each line needs one number with its country code.'),
    ).toBeOnTheScreen();
    type('wa-group-create-name', ' New ');
    type('wa-group-create-phones', '+91 98000 00002\n\n919800000003');
    await press('wa-group-create-submit');
    expect(callsTo(g.CrmAppWaCreateGroupDocument)[0]?.[1]).toEqual({
      input: { account_key: 'default', name: 'New', phones: ['+91 98000 00002', '919800000003'] },
    });
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('keeps WhatsApp’s reason when it refuses, and stays on the form', async () => {
    answers.set(g.CrmAppWaCreateGroupDocument, () => {
      throw new Error('WhatsApp refused: not allowed');
    });
    renderWithTheme(<WaGroupCreateScreen />);
    type('wa-group-create-name', 'New');
    type('wa-group-create-phones', '919800000002');
    await press('wa-group-create-submit');
    expect(
      await screen.findByText('It did not work: WhatsApp refused: not allowed'),
    ).toBeOnTheScreen();
    expect(mockNav.goBack).not.toHaveBeenCalled();
  });
});

describe('WaGroupScreen', () => {
  beforeEach(() => {
    mockParams = { accountKey: 'default', group: GROUP };
  });

  it('shows what was said lately, from Duncit or a member', async () => {
    answers.set(g.CrmAppWaGroupHistoryDocument, () => ({
      waGroupHistory: [
        {
          id: 'h1',
          from_me: true,
          author: '919800000001',
          author_name: '',
          text: 'Hi all',
          kind: 'chat',
          has_media: false,
          sent_at: '2026-12-01T06:00:00.000Z',
        },
        {
          id: 'h2',
          from_me: false,
          author: '919800000002',
          author_name: '',
          text: '',
          kind: 'image',
          has_media: true,
          sent_at: null,
        },
      ],
    }));
    renderWithTheme(<WaGroupScreen />);
    expect(await screen.findByText('Hi all')).toBeOnTheScreen();
    expect(screen.getByText('image')).toBeOnTheScreen();
    expect(screen.getByText(/^919800000002 · /)).toBeOnTheScreen();
    expect(screen.getByText(/^Duncit · /)).toBeOnTheScreen();
    expect(callsTo(g.CrmAppWaGroupHistoryDocument)[0]?.[1]).toEqual({ input: REF, limit: 20 });
  });

  it('says when nothing was said, and names the group and its community', async () => {
    mockParams = { accountKey: 'default', group: UNNAMED };
    renderWithTheme(<WaGroupScreen />);
    expect(await screen.findByText('No messages to show.')).toBeOnTheScreen();
    expect(screen.getByText(UNNAMED.group_jid)).toBeOnTheScreen();
    expect(screen.queryByText('Lucknow')).toBeNull();
  });

  it('posts words or a picture, and says when WhatsApp did not deliver it', async () => {
    let status = 'SENT';
    answers.set(g.CrmAppWaPostToGroupDocument, () => ({
      waPostToGroup: {
        id: 'p',
        status,
        error: status === 'FAILED' ? 'OpenWA POST failed (500)' : '',
      },
    }));
    renderWithTheme(<WaGroupScreen />);
    await screen.findByText('No messages to show.');
    await press('wa-group-post-send');
    expect(await screen.findByText('This is needed.')).toBeOnTheScreen();
    type('wa-group-post-image', 'http://x/p.jpg');
    await press('wa-group-post-send');
    expect(await screen.findByText('Use an https:// address.')).toBeOnTheScreen();
    type('wa-group-post-image', '');
    type('wa-group-post-text', 'See you');
    await press('wa-group-post-send');
    expect(callsTo(g.CrmAppWaPostToGroupDocument)[0]?.[1]).toEqual({
      input: { ...REF, text: 'See you', image_url: '' },
    });
    expect(await screen.findByText('Done.')).toBeOnTheScreen();
    // Sent: the form is empty, so a second tap cannot post it again.
    expect(screen.getByTestId('wa-group-post-text').props.value).toBe('');
    await press('wa-group-post-send');
    expect(await screen.findByText('This is needed.')).toBeOnTheScreen();
    expect(callsTo(g.CrmAppWaPostToGroupDocument)).toHaveLength(1);

    status = 'FAILED';
    type('wa-group-post-text', 'Again');
    await press('wa-group-post-send');
    expect(await screen.findByText('It did not work: OpenWA POST failed (500)')).toBeOnTheScreen();
    expect(screen.queryByText('Done.')).toBeNull();
    // Refused: the words stay, to be sent again.
    expect(screen.getByTestId('wa-group-post-text').props.value).toBe('Again');
  });

  it('adds and promotes at once, and asks before taking anyone out or their admin away', async () => {
    for (const doc of [
      g.CrmAppWaAddGroupMembersDocument,
      g.CrmAppWaRemoveGroupMembersDocument,
      g.CrmAppWaPromoteGroupAdminsDocument,
      g.CrmAppWaDemoteGroupAdminsDocument,
    ]) {
      answers.set(doc, () => ({ ok: true }));
    }
    renderWithTheme(<WaGroupScreen />);
    await screen.findByText('No messages to show.');
    await press('wa-group-people-add');
    expect(await screen.findByText('This is needed.')).toBeOnTheScreen();
    type('wa-group-people-phones', '919800000002\n919800000003');
    const people = { input: { ...REF, phones: ['919800000002', '919800000003'] } };
    await press('wa-group-people-add');
    expect(callsTo(g.CrmAppWaAddGroupMembersDocument)[0]?.[1]).toEqual(people);
    await press('wa-group-people-promote');
    expect(callsTo(g.CrmAppWaPromoteGroupAdminsDocument)[0]?.[1]).toEqual(people);

    await press('wa-group-people-remove');
    expect(screen.getByText('These people leave the group on WhatsApp at once.')).toBeOnTheScreen();
    await press('wa-group-confirm-cancel');
    expect(callsTo(g.CrmAppWaRemoveGroupMembersDocument)).toHaveLength(0);
    await press('wa-group-people-remove');
    await press('wa-group-confirm-confirm');
    await waitFor(() =>
      expect(callsTo(g.CrmAppWaRemoveGroupMembersDocument)[0]?.[1]).toEqual(people),
    );

    await press('wa-group-people-demote');
    expect(screen.getByText('These people stop being group admins at once.')).toBeOnTheScreen();
    await press('wa-group-confirm-confirm');
    await waitFor(() =>
      expect(callsTo(g.CrmAppWaDemoteGroupAdminsDocument)[0]?.[1]).toEqual(people),
    );
  });

  it('renames the group, sets its description and its picture, checking each first', async () => {
    for (const doc of [
      g.CrmAppWaRenameGroupDocument,
      g.CrmAppWaSetGroupDescriptionDocument,
      g.CrmAppWaSetGroupPictureDocument,
    ]) {
      answers.set(doc, () => ({ ok: true }));
    }
    renderWithTheme(<WaGroupScreen />);
    await screen.findByText('No messages to show.');
    type('wa-group-rename-value', ' ');
    await press('wa-group-rename-save');
    expect(await screen.findByText('This is needed.')).toBeOnTheScreen();
    type('wa-group-rename-value', ' Sketch Club ');
    await press('wa-group-rename-save');
    expect(callsTo(g.CrmAppWaRenameGroupDocument)[0]?.[1]).toEqual({
      input: { ...REF, text: 'Sketch Club' },
    });
    type('wa-group-describe-value', 'a'.repeat(2049));
    await press('wa-group-describe-save');
    expect(await screen.findByText('Keep it under 2048 characters.')).toBeOnTheScreen();
    type('wa-group-describe-value', 'Every Sunday');
    await press('wa-group-describe-save');
    expect(callsTo(g.CrmAppWaSetGroupDescriptionDocument)[0]?.[1]).toEqual({
      input: { ...REF, text: 'Every Sunday' },
    });
    await press('wa-group-picture-save');
    expect(await screen.findByText('Use an https:// address.')).toBeOnTheScreen();
    type('wa-group-picture-value', 'https://duncit.com/p.jpg');
    await press('wa-group-picture-save');
    expect(callsTo(g.CrmAppWaSetGroupPictureDocument)[0]?.[1]).toEqual({
      input: { ...REF, url: 'https://duncit.com/p.jpg' },
    });
  });

  it('shows the invite link, resets it after asking, and says when it cannot be read', async () => {
    answers.set(g.CrmAppWaGroupInviteLinkDocument, () => ({
      waGroupInviteLink: 'https://chat.whatsapp.com/old',
    }));
    answers.set(g.CrmAppWaResetGroupInviteLinkDocument, () => ({
      waResetGroupInviteLink: 'https://chat.whatsapp.com/new',
    }));
    renderWithTheme(<WaGroupScreen />);
    await screen.findByText('No messages to show.');
    await press('wa-group-show-invite');
    expect(await screen.findByText('https://chat.whatsapp.com/old')).toBeOnTheScreen();
    await press('wa-group-reset-invite');
    expect(screen.getByText('The current invite link stops working at once.')).toBeOnTheScreen();
    await press('wa-group-confirm-confirm');
    expect(await screen.findByText('https://chat.whatsapp.com/new')).toBeOnTheScreen();
    expect(callsTo(g.CrmAppWaResetGroupInviteLinkDocument)[0]?.[1]).toEqual({ input: REF });

    answers.set(g.CrmAppWaGroupInviteLinkDocument, () => {
      throw new Error('not an admin');
    });
    await press('wa-group-show-invite');
    expect(await screen.findByText('It did not work: not an admin')).toBeOnTheScreen();
  });
});
