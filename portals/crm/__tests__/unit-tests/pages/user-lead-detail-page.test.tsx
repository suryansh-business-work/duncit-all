import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { WA_LEAD_LISTS, WA_PROFILE_PICTURE } from '@/components/wa-shared/waOps.gql';
import { WA_DELETE_USER_LEADS, WA_UPDATE_USER_LEAD } from '@/pages/tools/whatsapp/whatsappQueries';
import UserLeadDetailPage from '@/pages/user-leads/UserLeadDetailPage';
import { WA_CHECK_NUMBER, WA_EDIT_LEAD, WA_LEAD_DETAIL, WA_LEAD_INSIGHT, type LeadDetail } from '@/pages/user-leads/waLeads.gql';
import { facetsMock, leadDetail, listsMock } from '../fixtures/waLeads';
import { renderWithApollo } from '../helpers/renderWithApollo';

const { notifySuccess, copyToClipboard } = vi.hoisted(() => ({ notifySuccess: vi.fn(), copyToClipboard: vi.fn(async () => true) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess }));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), copyToClipboard }));
// The chat has its own suite; here it only shows what it was given.
vi.mock('@/components/wa-shared/WaConversation', () => ({
  default: (props: { phone: string; name: string; leadId?: string; blockedReason?: string | null; initialText?: string }) => (
    <div data-testid="chat">{JSON.stringify([props.phone, props.name, props.leadId, props.blockedReason, props.initialText ?? null])}</div>
  ),
}));

const typed = (lead: LeadDetail) => ({
  __typename: 'WaUserLead',
  ...lead,
  source_groups: lead.source_groups.map((ref) => ({ __typename: 'WaSourceRef', ...ref })),
  source_communities: lead.source_communities.map((ref) => ({ __typename: 'WaSourceRef', ...ref })),
  duncit_user: lead.duncit_user && { __typename: 'CrmMatchedUser', ...lead.duncit_user },
});
const leadMock = (lead: LeadDetail | null): MockedResponse => ({
  request: { query: WA_LEAD_DETAIL, variables: { id: 'l1' } },
  maxUsageCount: 5,
  result: { data: { waUserLead: lead && typed(lead) } },
});
const pictureMock = (url: string | null = null): MockedResponse => ({
  request: { query: WA_PROFILE_PICTURE, variables: () => true },
  maxUsageCount: 5,
  result: { data: { waProfilePicture: url } },
});

const openPage = (lead: LeadDetail | null, mocks: MockedResponse[] = [], tab = '', defaults = [pictureMock(), facetsMock(), listsMock()]) =>
  renderWithApollo(<UserLeadDetailPage />, [...mocks, leadMock(lead), ...defaults], {
    route: `/user-leads/l1${tab && `?selectedtab=${tab}`}`,
    path: '/user-leads/:id',
  });
const heading = (name: string) => screen.findByRole('heading', { level: 2, name });
const fact = (key: string) => screen.getByTestId(`wa-fact-${key}`).lastElementChild?.textContent;
const chips = () => within(screen.getByTestId('wa-lead-chips'));

beforeEach(() => {
  notifySuccess.mockClear();
  copyToClipboard.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a WhatsApp lead', () => {
  it('shows who it is with every fact, tag, group and community', async () => {
    openPage(leadDetail());
    expect(await heading('Asha Rao')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+919876543210' })).toHaveAttribute('href', 'https://web.whatsapp.com/send?phone=919876543210');
    expect(chips().getByText('New')).toBeInTheDocument();
    expect(chips().getByText('On WhatsApp')).toBeInTheDocument();
    expect(chips().getByText('Group admin')).toBeInTheDocument();
    expect(chips().getByText('Saved contact')).toBeInTheDocument();
    expect(chips().queryByText('Business account')).toBeNull();
    expect(fact('push')).toBe('asha');
    expect(fact('city')).toBe('Lucknow');
    expect(fact('state')).toBe('Uttar Pradesh');
    expect(fact('account')).toBe('+919800000001');
    expect(fact('added')).toBe(formatDateTime('2026-05-02T10:20:00.000Z'));
    expect(fact('sent')).toBe('2');
    expect(fact('groupMessages')).toBe('14');
    expect(fact('replied')).toBe('Yes');
    expect(fact('lastText')).toBe('See you there');
    expect(within(screen.getByTestId('wa-lead-tags')).getByText('VIP')).toBeInTheDocument();
    expect(screen.getByText('Wants weekend events for children.')).toBeInTheDocument();
    expect(screen.getByText(/82% sure/)).toBeInTheDocument();
    expect(screen.getByText('Met at the Sunday walk')).toBeInTheDocument();
    expect(screen.getByText('Groups (1)')).toBeInTheDocument();
    // The group with its community, and the community by itself.
    expect(screen.getByText('Weekend Treks · Community: Mumbai Foodies')).toBeInTheDocument();
    expect(screen.getByText('Communities (1)')).toBeInTheDocument();
    expect(screen.getByTestId('duncit-user-none')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-already-duncit')).toBeNull();
    expect(screen.queryByTestId('wa-opted-out')).toBeNull();
  });

  it('names a nameless lead by its number and dashes what is not known', async () => {
    openPage(
      leadDetail({
        name: '', push_name: null, city: null, source_account: null, imported_at: null, tags: [], ai_tags: [], ai_summary: null, ai_tagged_at: null,
        notes: null, source_groups: [], source_communities: [], has_replied: false, last_message_text: null, is_business: true,
      }),
    );
    expect(await heading('+919876543210')).toBeInTheDocument();
    expect(chips().getByText('Business account')).toBeInTheDocument();
    for (const key of ['push', 'city', 'account', 'added', 'lastText']) expect(fact(key)).toBe('—');
    expect(fact('replied')).toBe('No');
    expect(screen.getByText(/AI has not read this lead yet/)).toBeInTheDocument();
    expect(screen.getAllByText('None')).toHaveLength(3);
    expect(screen.queryByText('Notes')).toBeNull();
  });

  it('shows the picture WhatsApp has of them', async () => {
    openPage(leadDetail(), [], '', [pictureMock('https://pps.whatsapp.test/a.jpg'), facetsMock(), listsMock()]);
    await heading('Asha Rao');
    await waitFor(() => expect(document.querySelector('.MuiAvatar-img')).toHaveAttribute('src', 'https://pps.whatsapp.test/a.jpg'));
  });

  it('says clearly that the person already uses Duncit, even when the saved flag is old', async () => {
    openPage(leadDetail({ is_duncit_user: false, duncit_user: { user_id: 'u1', full_name: 'Asha R', email: 'asha@example.test', phone: null, profile_photo: null } }));
    await heading('Asha Rao');
    expect(screen.getByTestId('wa-already-duncit')).toHaveTextContent('Asha R already uses Duncit. No need to invite them again.');
    expect(chips().getByText('Uses Duncit')).toBeInTheDocument();
    expect(screen.getByTestId('duncit-user-box')).toHaveTextContent('asha@example.test');
  });

  it('names the lead when the account of a saved Duncit user is not found', async () => {
    openPage(leadDetail({ is_duncit_user: true, duncit_user: null }));
    await heading('Asha Rao');
    expect(screen.getByTestId('wa-already-duncit')).toHaveTextContent('Asha Rao already uses Duncit. No need to invite them again.');
    expect(chips().getByText('Uses Duncit')).toBeInTheDocument();
  });

  it('says who left them out of campaigns, when and why', async () => {
    openPage(leadDetail({ do_not_campaign: true, do_not_campaign_by: 'Ravi', do_not_campaign_at: '2026-11-25T10:00:00.000Z', do_not_campaign_reason: 'Competitor' }));
    await heading('Asha Rao');
    expect(screen.getByTestId('wa-no-campaign')).toHaveTextContent(`Left out of campaigns by Ravi on ${formatDateTime('2026-11-25T10:00:00.000Z')}. Competitor`);
  });

  it('says who left them out is not known when it was not kept', async () => {
    openPage(leadDetail({ do_not_campaign: true }));
    await heading('Asha Rao');
    expect(screen.getByTestId('wa-no-campaign')).toHaveTextContent('Left out of campaigns by Unknown on Unknown.');
  });

  it('checks the number on WhatsApp, and shows the answer or why it failed', async () => {
    openPage(leadDetail({ number_status: 'UNKNOWN' }), [
      { request: { query: WA_CHECK_NUMBER, variables: { id: 'l1' } }, result: { errors: [new GraphQLError('The gateway could not be reached')] } },
      {
        request: { query: WA_CHECK_NUMBER, variables: { id: 'l1' } },
        result: { data: { waCheckNumber: { __typename: 'WaUserLead', id: 'l1', number_status: 'NOT_ON_WHATSAPP', number_checked_at: '2026-11-30T10:00:00.000Z' } } },
      },
    ]);
    await heading('Asha Rao');
    fireEvent.click(screen.getByRole('button', { name: 'Check on WhatsApp' }));
    expect(await screen.findByText('The gateway could not be reached')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check on WhatsApp' }));
    await waitFor(() => expect(chips().getByText('Not on WhatsApp')).toBeInTheDocument());
    expect(fact('checked')).toBe(formatDateTime('2026-11-30T10:00:00.000Z'));
  });

  it('warns when the lead does not exist, and cannot delete it', async () => {
    openPage(null);
    expect(await screen.findByText('Lead not found.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('shows the query error instead of the lead', async () => {
    renderWithApollo(<UserLeadDetailPage />, [{ request: { query: WA_LEAD_DETAIL, variables: { id: 'l1' } }, error: new Error('Network down') }], {
      route: '/user-leads/l1',
      path: '/user-leads/:id',
    });
    expect(await screen.findByText('Network down')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('goes back to the page the user came from', async () => {
    render(
      <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[leadMock(leadDetail()), pictureMock(), facetsMock(), listsMock()]}>
        <MemoryRouter initialEntries={['/user-leads', '/user-leads/l1']} initialIndex={1}>
          <Routes>
            <Route path="/user-leads" element={<p>Leads list</p>} />
            <Route path="/user-leads/:id" element={<UserLeadDetailPage />} />
          </Routes>
        </MemoryRouter>
      </MockedProvider>,
    );
    await heading('Asha Rao');
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(await screen.findByText('Leads list')).toBeInTheDocument();
  });

  it('deletes the lead after a yes and returns to the leads', async () => {
    const deleted = vi.fn(() => ({ data: { waDeleteUserLeads: 1 } }));
    openPage(leadDetail(), [{ request: { query: WA_DELETE_USER_LEADS, variables: { ids: ['l1'] } }, result: deleted }]);
    await heading('Asha Rao');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this lead?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Deleted 1 lead.'));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/user-leads$/);
  });

  it('keeps the lead when the answer is no', async () => {
    openPage(leadDetail());
    await heading('Asha Rao');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('location')).toHaveTextContent('/user-leads/l1');
  });
});

describe('its messages', () => {
  it('opens the chat with this lead, ready to write', async () => {
    openPage(leadDetail());
    await heading('Asha Rao');
    fireEvent.click(screen.getByRole('tab', { name: 'Messages' }));
    expect(await screen.findByTestId('chat')).toHaveTextContent('["919876543210","Asha Rao","l1",null,null]');
    expect(screen.getByTestId('location')).toHaveTextContent('selectedtab=messages');
  });

  it('blocks writing to a person who asked to stop, and says only they can lift it', async () => {
    openPage(leadDetail({ opted_out_at: '2026-11-25T10:00:00.000Z' }), [], 'messages');
    expect(await screen.findByTestId('wa-opted-out')).toHaveTextContent(
      `This person asked not to be messaged on ${formatDateTime('2026-11-25T10:00:00.000Z')}. Only a new message from them lifts this.`,
    );
    expect(screen.getByTestId('chat')).toHaveTextContent('"Asked not to be messaged"');
    expect(chips().getByText('Asked to stop')).toBeInTheDocument();
  });

  it('opens again once they wrote after it', async () => {
    openPage(leadDetail({ opted_out_at: '2026-11-25T10:00:00.000Z', last_received_at: '2026-11-26T10:00:00.000Z' }), [], 'messages');
    expect(await screen.findByTestId('chat')).not.toHaveTextContent('Asked not to be messaged');
    expect(screen.queryByTestId('wa-opted-out')).toBeNull();
  });
});

describe('its AI insight', () => {
  const insight = { __typename: 'WaLeadInsight', summary: 'Asks about children’s events.', intent: '', next_step: 'Send the Sunday plan.', suggested_reply: 'Hi Asha, this Sunday?' };
  const insightMock = (result: MockedResponse['result']): MockedResponse => ({ request: { query: WA_LEAD_INSIGHT, variables: { id: 'l1' } }, result });

  it('is read only when asked for, and its reply can be copied or taken into a message', async () => {
    openPage(leadDetail(), [insightMock({ data: { waAiLeadInsight: insight } })], 'insight');
    expect(await screen.findByText('No insight yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Read with AI' }));
    expect(await screen.findByText('Asks about children’s events.')).toBeInTheDocument();
    expect(screen.getByText('Send the Sunday plan.')).toBeInTheDocument();
    expect(screen.getByText('None')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Read again' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy the reply' }));
    expect(copyToClipboard).toHaveBeenCalledWith('Hi Asha, this Sunday?');
    fireEvent.click(screen.getByRole('button', { name: 'Use in a message' }));
    expect(await screen.findByTestId('chat')).toHaveTextContent('"Hi Asha, this Sunday?"');
    // Still there on the way back: reading it again would cost another AI call.
    fireEvent.click(screen.getByRole('tab', { name: 'AI insight' }));
    expect(await screen.findByText('Asks about children’s events.')).toBeInTheDocument();
  });

  it('offers no reply when AI has none, and says why it could not answer', async () => {
    openPage(
      leadDetail(),
      [insightMock({ errors: [new GraphQLError('AI is busy.')] }), insightMock({ data: { waAiLeadInsight: { ...insight, suggested_reply: '' } } })],
      'insight',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Read with AI' }));
    expect(await screen.findByText('AI is busy.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Read with AI' }));
    expect(await screen.findByText('Asks about children’s events.')).toBeInTheDocument();
    expect(screen.queryByText('AI is busy.')).toBeNull();
    expect(screen.queryByText('Suggested reply')).toBeNull();
  });
});

describe('editing it', () => {
  const editMock = (input: object, result: MockedResponse['result']): MockedResponse => ({ request: { query: WA_EDIT_LEAD, variables: { id: 'l1', input } }, result });
  const unchanged = {
    name: 'Asha Rao', city: 'Lucknow', area: 'Gomti Nagar', state: 'Uttar Pradesh', user_type: 'Parent', language: 'Hindi', stage: 'NEW', tags: ['VIP'], notes: 'Met at the Sunday walk', list_ids: ['m1'],
  };
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  it('saves the fields and lists, leaving the campaign flag as it is, and shows the new values', async () => {
    const answer = vi.fn(() => ({ data: { waUpdateUserLead: typed(leadDetail({ name: 'Asha R' })) } }));
    openPage(leadDetail(), [editMock({ ...unchanged, name: 'Asha R' }, answer)], 'edit');
    fireEvent.change(await screen.findByRole('textbox', { name: 'Name' }), { target: { value: 'Asha R' } });
    save();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Lead saved.'));
    expect(answer).toHaveBeenCalledTimes(1);
    expect(await heading('Asha R')).toBeInTheDocument();
  });

  it('leaves a person out of campaigns with a reason', async () => {
    const answer = vi.fn(() => ({ data: { waUpdateUserLead: typed(leadDetail({ do_not_campaign: true, do_not_campaign_reason: 'Asked by phone', do_not_campaign_by: 'Me' })) } }));
    openPage(leadDetail(), [editMock({ ...unchanged, do_not_campaign: true, do_not_campaign_reason: 'Asked by phone' }, answer)], 'edit');
    fireEvent.click(await screen.findByRole('switch', { name: 'Do not include in campaigns' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Reason' }), { target: { value: 'Asked by phone' } });
    save();
    expect(await screen.findByTestId('wa-no-campaign')).toHaveTextContent('Asked by phone');
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('shows why a save was refused', async () => {
    openPage(leadDetail(), [editMock(unchanged, { errors: [new GraphQLError('Leads can only be put in manual lists that exist.')] })], 'edit');
    await screen.findByRole('textbox', { name: 'Name' });
    save();
    expect(await screen.findByText('Leads can only be put in manual lists that exist.')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('says the lists could not be read, and never empties them because of it', async () => {
    const { list_ids: _lists, ...withoutLists } = unchanged;
    const answer = vi.fn(() => ({ data: { waUpdateUserLead: typed(leadDetail()) } }));
    const failing: MockedResponse = { request: { query: WA_LEAD_LISTS }, maxUsageCount: 5, result: { errors: [new GraphQLError('Lists are not available.')] } };
    openPage(leadDetail(), [editMock(withoutLists, answer)], 'edit', [pictureMock(), facetsMock(), failing]);
    expect(await screen.findByText('Lists are not available.')).toBeInTheDocument();
    save();
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
  });

  it('changes the phone number in its own dialog', async () => {
    const answer = vi.fn(() => ({ data: { waUpdateUserLead: { __typename: 'WaUserLead', id: 'l1', phone: '919811111111', name: 'Asha Rao' } } }));
    openPage(leadDetail(), [{ request: { query: WA_UPDATE_USER_LEAD, variables: { id: 'l1', input: { name: 'Asha Rao', phone: '919811111111' } } }, result: answer }], 'edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Change phone number' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit user lead' }));
    fireEvent.change(dialog.getByRole('textbox', { name: /Phone/ }), { target: { value: '919811111111' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('leaves the number alone on Cancel', async () => {
    openPage(leadDetail(), [], 'edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Change phone number' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
