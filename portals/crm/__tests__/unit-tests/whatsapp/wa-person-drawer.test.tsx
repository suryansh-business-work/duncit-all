import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import PersonDrawer from '@/pages/tools/whatsapp/browser/person/PersonDrawer';
import { isOptedOut } from '@/pages/tools/whatsapp/browser/person/useLeadOfPhone';
import {
  WA_ADD_CONTACTS_TO_LEADS,
  WA_CONTACT,
  WA_LEAD_OF_PHONE,
  type ContactDetail,
  type LeadOfPhone,
} from '@/pages/tools/whatsapp/browser/browser.gql';
import { WA_LEAD_LISTS, WA_MESSAGES, WA_PROFILE_PICTURE } from '@/components/wa-shared/waOps.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { contactDetail, opsMock, recordingMock } from './fixtures';

const contactMock = (contact: ContactDetail | null, uses = Number.POSITIVE_INFINITY): MockedResponse => ({
  request: { query: WA_CONTACT, variables: { id: 'u1' } },
  result: { data: { waContact: contact } },
  maxUsageCount: uses,
});
const pictureMock = (url: string | null): MockedResponse => ({
  request: { query: WA_PROFILE_PICTURE, variables: { phone: '919000000001' } },
  result: { data: { waProfilePicture: url } },
});
const messagesMock: MockedResponse = {
  request: { query: WA_MESSAGES, variables: () => true },
  result: { data: { waMessages: { __typename: 'WaLeadMessagePage', total: 0, page: 1, items: [] } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};
const leadMock = (items: LeadOfPhone[]): MockedResponse => ({
  request: {
    query: WA_LEAD_OF_PHONE,
    variables: { input: { page: 1, page_size: 1, filters: [{ field: 'phone', op: 'eq', value: '919000000001' }] } },
  },
  result: { data: { waUserLeads: { items } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});
const lead = (over: Partial<LeadOfPhone> = {}): LeadOfPhone => ({ id: 'l7', phone: '919000000001', opted_out_at: null, last_received_at: null, ...over });

const renderDrawer = (mocks: MockedResponse[], id: string | null = 'u1') => {
  const onClose = vi.fn();
  const onAdded = vi.fn();
  renderWithApollo(<PersonDrawer id={id} onClose={onClose} onAdded={onAdded} />, [opsMock(), messagesMock, ...mocks], { route: '/tools/whatsapp' });
  return { onClose, onAdded };
};

describe('PersonDrawer', () => {
  it('stays closed with nobody to show', () => {
    renderDrawer([], null);
    expect(screen.queryByRole('button', { name: 'Close details' })).toBeNull();
  });

  it('shows every fact, the picture, all groups and the account', async () => {
    renderDrawer([
      contactMock(
        contactDetail({
          verified_name: 'Ravi Studios',
          last_message_at: '2026-11-29T08:00:00.000Z',
          last_message_text: 'Who is coming?',
          is_blocked: true,
          duncit_user: { user_id: 'd1', full_name: 'Ravi K', email: 'ravi@example.test', phone: null, profile_photo: null },
        }),
      ),
      pictureMock('https://pps.example.test/ravi.jpg'),
    ]);
    expect(await screen.findByRole('img', { name: 'Profile picture of Ravi Kumar' })).toHaveAttribute('src', 'https://pps.example.test/ravi.jpg');
    expect(screen.getByRole('heading', { level: 2, name: 'Ravi Kumar' })).toBeInTheDocument();
    expect(screen.getByText('Business account, Saved contact, Blocked, Admin of 1 group')).toBeInTheDocument();
    expect(screen.getByText('Ravi K')).toBeInTheDocument();
    expect(screen.getByText('Ravi Studios')).toBeInTheDocument();
    expect(screen.getByText('+919812345678')).toBeInTheDocument();
    expect(screen.getByText(/^Who is coming\? · /)).toBeInTheDocument();
    expect(screen.getByText('In 1 group')).toBeInTheDocument();
    expect(screen.getByText('In 0 communities')).toBeInTheDocument();
    expect(screen.getByText('None')).toBeInTheDocument();
    expect(screen.getByTestId('duncit-user-box')).toHaveTextContent('Ravi K uses Duncit');
    expect(screen.getByTestId('wa-conversation')).toBeInTheDocument();
  });

  it('dashes a country WhatsApp did not give', async () => {
    renderDrawer([contactMock(contactDetail({ country: null })), pictureMock(null)]);
    expect((await screen.findByText('Country')).parentElement).toHaveTextContent(/^Country—$/);
  });

  it('folds a long list of groups', async () => {
    const groups = Array.from({ length: 14 }, (_item, index) => ({ jid: `g${index}`, name: `Group ${index}`, is_admin: false }));
    renderDrawer([contactMock(contactDetail({ groups })), pictureMock(null)]);
    expect(await screen.findByText('In 14 groups')).toBeInTheDocument();
    expect(screen.queryByText('Group 13')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+2 more' }));
    expect(screen.getByText('Group 13')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.queryByText('Group 13')).toBeNull();
  });

  it('makes the person a lead, then shows the link to it', async () => {
    const add = recordingMock(WA_ADD_CONTACTS_TO_LEADS, {
      data: { waAddContactsToLeads: { __typename: 'WaAddLeadsResult', added: 1, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 } },
    });
    const { onAdded } = renderDrawer([
      contactMock(contactDetail(), 1),
      contactMock(contactDetail({ is_lead: true })),
      pictureMock(null),
      leadMock([lead()]),
      { request: { query: WA_LEAD_LISTS }, result: { data: { waLeadLists: [] } } },
      add.mock,
    ]);
    expect(await screen.findByTestId('duncit-user-none')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Write with AI' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add to leads' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add 1 person to leads' }));
    fireEvent.click(dialog.getByTestId('wa-add-submit'));
    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    expect(add.seen).toHaveBeenCalledWith({ input: { selection: { ids: ['u1'] }, tags: [], list_id: null } });
    expect(await screen.findByText('This person is already a lead.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open the lead' })).toHaveAttribute('href', '/user-leads/l7');
    expect(screen.getByRole('button', { name: 'Write with AI' })).toBeInTheDocument();
  });

  it('leaves the person as they are when adding is cancelled', async () => {
    const add = recordingMock(WA_ADD_CONTACTS_TO_LEADS, { data: null });
    const { onAdded } = renderDrawer([
      contactMock(contactDetail()),
      pictureMock(null),
      { request: { query: WA_LEAD_LISTS }, result: { data: { waLeadLists: [] } } },
      add.mock,
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add to leads' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add 1 person to leads' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add 1 person to leads' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Add to leads' })).toBeInTheDocument();
    expect(add.seen).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('says when the lead it was is gone', async () => {
    renderDrawer([contactMock(contactDetail({ is_lead: true })), pictureMock(null), leadMock([])]);
    expect(await screen.findByText('The lead was not found. It may have been deleted.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open the lead' })).toBeNull();
  });

  it('does not let you write to someone who asked to stop', async () => {
    renderDrawer([contactMock(contactDetail({ is_lead: true })), pictureMock(null), leadMock([lead({ opted_out_at: '2026-11-20T08:00:00.000Z' })])]);
    expect(await screen.findByText(/They asked not to be messaged/)).toBeInTheDocument();
    expect(screen.getByTestId('wa-message-send')).toBeDisabled();
  });

  it('cannot add or write to a person whose number is hidden, and says what to try', async () => {
    renderDrawer([contactMock(contactDetail({ phone: '', number_hidden: true, is_my_contact: false, is_business: false, admin_of: 0 }))]);
    expect(await screen.findByText(/WhatsApp hides this number, so you cannot write/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to leads' })).toBeNull();
    expect(screen.queryByTestId('wa-conversation')).toBeNull();
    expect(screen.getByText('Personal account')).toBeInTheDocument();
  });

  it('falls back to the number for a person with no name', async () => {
    renderDrawer([contactMock(contactDetail({ display_name: '', name: '', push_name: null })), pictureMock(null)]);
    expect(await screen.findByRole('heading', { level: 2, name: '+919000000001' })).toBeInTheDocument();
  });

  it('says when the contact is gone, or cannot be read', async () => {
    renderDrawer([contactMock(null)]);
    expect(await screen.findByText('This contact is no longer here.')).toBeInTheDocument();
  });

  it('shows the error when the contact cannot be read', async () => {
    const { onClose } = renderDrawer([{ request: { query: WA_CONTACT, variables: { id: 'u1' } }, error: new Error('Network down') }]);
    expect(await screen.findByText('Network down')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('isOptedOut', () => {
  it('holds until the person writes after asking to stop', () => {
    const at = '2026-11-20T08:00:00.000Z';
    expect(isOptedOut({ opted_out_at: null, last_received_at: at })).toBe(false);
    expect(isOptedOut({ opted_out_at: at, last_received_at: null })).toBe(true);
    expect(isOptedOut({ opted_out_at: at, last_received_at: at })).toBe(true);
    expect(isOptedOut({ opted_out_at: at, last_received_at: '2026-11-19T08:00:00.000Z' })).toBe(true);
    expect(isOptedOut({ opted_out_at: at, last_received_at: '2026-11-21T08:00:00.000Z' })).toBe(false);
  });
});
