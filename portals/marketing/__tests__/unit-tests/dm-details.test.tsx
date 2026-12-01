import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from '../mocks/reel-apollo-mock';
import {
  makeAiReply,
  makeChannel,
  makeChatActions,
  makeChatSummary,
  makeDmMessage,
  makeInsight,
  makeLeadOption,
  makeMappedLead,
  makePipelineLead,
  makeSentiment,
  makeThread,
} from '../mocks';
import { __setTableRows } from './table-mock';
import type { SocialConversation, SocialConversationThread, SocialMessage } from '../../src/pages/inbox-page/dm.queries';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn(async () => true) }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
  useConfirm: () => dialogsMock.confirm,
}));
vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));
const userCtx = vi.hoisted(() => ({ user: null as { user_id: string; roles: string[] } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => userCtx,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import DetailsPane from '../../src/pages/direct-messages/details/DetailsPane';
import { sharedFiles, sharedLinks, sharedPlaces } from '../../src/pages/direct-messages/details/shared-items';
import { PROMOTE_MARKETING_LEAD, SOCIAL_CHAT_LEAD_OPTIONS, SOCIAL_CHAT_LINK_INSIGHTS, SOCIAL_CHAT_SUMMARIES } from '../../src/pages/direct-messages/queries';

type PaneProps = Parameters<typeof DetailsPane>[0];

const AT = '2026-11-25T08:00:00.000Z';

const renderThread = (thread: SocialConversationThread, over: Partial<PaneProps> = {}) => {
  const props: PaneProps = { thread, channel: makeChannel(), actions: makeChatActions(), onChanged: vi.fn(), onOpenChat: vi.fn(), ...over };
  const view = renderWithProviders(<DetailsPane {...props} />);
  return { ...props, unmount: view.unmount };
};
const renderChat = (conversation: Partial<SocialConversation> = {}, over: Partial<PaneProps> = {}) => renderThread(makeThread({}, conversation), over);
const renderMessages = (messages: Partial<SocialMessage>[]) => renderThread(makeThread({ messages: messages.map((message) => makeDmMessage(message)) }));

const section = (name: string) => screen.getByTestId(`chat-section-${name}`);
/** The row that opens a section: its first button. */
const row = (name: string) => within(section(name)).getAllByRole('button')[0];
const open = (name: string) => {
  fireEvent.click(row(name));
  return within(section(name));
};
const signIn = (...roles: string[]) => {
  userCtx.user = { user_id: 'u1', roles };
};

beforeEach(() => {
  resetApollo();
  __setTableRows([]);
  vi.clearAllMocks();
  dialogsMock.confirm.mockResolvedValue(true);
  signIn('MARKETING_MANAGER');
});

describe('the sections', () => {
  const SECTIONS = [
    ['sentiment', 'Sentiment', 'Not read yet', 'The AI has not read how this person feels yet.'],
    ['lead', 'Lead and mapping', 'Not mapped', 'This person is not mapped to a lead yet.'],
    ['work', 'Assignee and status', 'Nobody', 'Mark done'],
    ['window', 'Messaging window', 'Open until fmt:2026-11-25T10:00:00.000Z', 'Any reply can be sent.'],
    ['auto-reply', 'AI auto-reply', 'Off', 'It never sees leads, bookings, payments, other chats or contact details.'],
    ['links', 'Tracked links', 'None sent', 'A link you send goes out as a tracked duncit.com link'],
    ['files', 'Images and files', 'None shared', 'Images, files and places either side sends in the chat are listed here.'],
    ['reviews', 'AI reviews of this chat', '', 'No reviews yet.'],
  ] as const;

  it.each(SECTIONS)('%s is closed with what is in it on its row, opens on a press and closes on the next', async (name, title, summary, inside) => {
    renderChat();
    expect(row(name)).toHaveAttribute('aria-expanded', 'false');
    expect(row(name)).toHaveTextContent(`${title}${summary}`);
    expect(section(name)).not.toHaveTextContent(inside);

    fireEvent.click(row(name));
    expect(row(name)).toHaveAttribute('aria-expanded', 'true');
    const region = within(section(name)).getByRole('region');
    expect(region).toHaveTextContent(inside);
    expect(region).toHaveAttribute('id', row(name).getAttribute('aria-controls'));
    expect(region).toHaveAttribute('aria-labelledby', row(name).id);

    fireEvent.click(row(name));
    expect(row(name)).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(section(name)).not.toHaveTextContent(inside));
  });

  it('are headings, so the pane can be walked by them', () => {
    renderChat();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Chat score',
      ...SECTIONS.map(([, title, summary]) => `${title}${summary}`),
    ]);
  });

  it('open from the keyboard: each row is a button in the tab order that takes focus and a key’s press', () => {
    renderChat();
    for (const [name] of SECTIONS) {
      const button = row(name);
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('tabindex', '0');
      act(() => button.focus());
      expect(button).toHaveFocus();
      // Enter or Space on a native button is a click that no pointer made.
      fireEvent.click(button, { detail: 0 });
      expect(button).toHaveAttribute('aria-expanded', 'true');
    }
    expect(screen.getAllByRole('region')).toHaveLength(SECTIONS.length);
  });

  it('opens one without closing another', () => {
    renderChat();
    open('sentiment');
    open('files');
    expect(row('sentiment')).toHaveAttribute('aria-expanded', 'true');
    expect(row('files')).toHaveAttribute('aria-expanded', 'true');
  });

  it('reads no review until its section is opened, then this chat’s, and opens a chat a review names', () => {
    const summary = makeChatSummary({ hot_chats: [{ conversation_id: 'dm9', person: 'Ravi', why: 'Asked twice' }] });
    answerQuery(SOCIAL_CHAT_SUMMARIES, { data: { socialChatSummaries: [summary] } });
    const { onOpenChat } = renderChat();
    expect(queryOptions.has(SOCIAL_CHAT_SUMMARIES)).toBe(false);
    fireEvent.click(open('reviews').getByRole('button', { name: 'Ravi' }));
    expect(queryOptions.get(SOCIAL_CHAT_SUMMARIES)?.variables).toEqual({ conversation_id: 'dm1', limit: 5 });
    expect(onOpenChat).toHaveBeenCalledWith('dm9', summary);
  });

  it('names who has the chat on the closed row', () => {
    renderChat({ assigned_user_id: 'u7', assigned_name: 'Ravi Boss' });
    expect(row('work')).toHaveTextContent('Assignee and statusRavi Boss');
  });

  it.each([
    ['a person’s reply only', { window_state: 'HUMAN_AGENT' as const, window_closes_at: AT }, `Open until fmt:${AT}`],
    ['closed', { window_state: 'CLOSED' as const, window_closes_at: null }, 'Closed'],
    ['nobody knows until when', { window_state: 'OPEN' as const, window_closes_at: null }, 'Open until'],
  ])('says on the closed row when replies close: %s', (_case, over, words) => {
    renderChat(over);
    expect(row('window').textContent?.trim()).toBe(`Messaging window${words}`);
  });

  it('has no window on a network without one', () => {
    renderChat({}, { channel: makeChannel({ platform: 'X', windowed: false }) });
    expect(screen.queryByTestId('chat-section-window')).not.toBeInTheDocument();
    expect(screen.getByTestId('chat-section-work')).toBeInTheDocument();
  });
});

describe('the person', () => {
  it('links their name to their profile, in a new tab that cannot reach this one', () => {
    renderChat();
    const link = within(screen.getByTestId('chat-person')).getByRole('link', { name: /Asha K/ });
    expect(link).toHaveAttribute('href', 'https://www.instagram.com/asha.k');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAccessibleName(/Opens their profile in a new tab/);
  });

  it('is only a name where the network gave no profile', () => {
    renderChat({ participant: { external_id: 'p', username: '', name: '', avatar_url: '', profile_url: '' } });
    const person = within(screen.getByTestId('chat-person'));
    expect(person.getByRole('heading', { level: 2, name: 'Unknown' })).toBeInTheDocument();
    expect(person.queryByRole('link')).not.toBeInTheDocument();
  });

  it('reads their photo and name again on a press, and waits while it does', () => {
    const { actions, unmount } = renderChat();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh photo and name' }));
    expect(actions.refreshPerson).toHaveBeenCalledTimes(1);
    unmount();
    renderChat({}, { actions: makeChatActions({ refreshing: true }) });
    expect(screen.getByRole('button', { name: 'Refresh photo and name' })).toBeDisabled();
  });

  it('shows their own picture, their lead’s where there is none, and no picture where neither has one', () => {
    const picture = () => screen.getByTestId('chat-person').querySelector('img');
    const bare = { external_id: 'p', username: 'asha.k', name: 'Asha K', avatar_url: '', profile_url: '' };
    const { unmount } = renderChat({ mapped_lead: makeMappedLead() });
    expect(picture()).toHaveAttribute('src', 'https://cdn/asha.jpg');
    unmount();
    const second = renderChat({ participant: bare, mapped_lead: makeMappedLead() });
    expect(picture()).toHaveAttribute('src', 'https://cdn/hall.jpg');
    second.unmount();
    renderChat({ participant: bare });
    expect(picture()).toBeNull();
  });

  it.each([
    ['SUPER_ADMIN', true],
    ['MARKETING_MANAGER', true],
    ['MARKETING_EDITOR', false],
    ['CITY_ADMIN', false],
  ])('%s may map it to a lead: %s', (role, may) => {
    signIn(role);
    renderChat();
    expect(screen.queryAllByTestId('chat-map-lead')).toHaveLength(may ? 1 : 0);
    expect(screen.getByTestId('chat-refresh-person')).toBeInTheDocument();
  });

  it('offers no mapping to somebody it does not know yet', () => {
    userCtx.user = null;
    renderChat();
    expect(screen.queryByTestId('chat-map-lead')).not.toBeInTheDocument();
  });

  it('maps from the icon: the dialog names the person, stays with a refusal and closes once it worked', async () => {
    answerQuery(SOCIAL_CHAT_LEAD_OPTIONS, { data: { socialChatLeadOptions: [makeLeadOption({ matched_on: ['HANDLE'] })] } });
    const map = vi.fn<(typeof actions)['map']>().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const actions = makeChatActions({ map });
    renderChat({}, { actions });
    const icon = screen.getByRole('button', { name: 'Map to a lead' });
    expect(icon).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(icon);
    const dialog = within(await screen.findByRole('dialog', { name: 'Map Asha K to a lead' }));
    fireEvent.mouseDown(dialog.getByRole('combobox', { name: 'Lead' }));
    fireEvent.click(await screen.findByRole('option', { name: /Grand Hall/ }));
    fireEvent.click(dialog.getByTestId('lead-map-save'));
    await waitFor(() => expect(map).toHaveBeenCalledWith({ type: 'VENUE_LEAD', lead_id: 'v1', update_social: true }));
    expect(screen.getByTestId('lead-map-dialog')).toBeInTheDocument();
    fireEvent.click(dialog.getByTestId('lead-map-save'));
    await waitFor(() => expect(screen.queryByTestId('lead-map-dialog')).not.toBeInTheDocument());
    expect(map).toHaveBeenCalledTimes(2);
  });
});

describe('how they feel', () => {
  it('asks the AI to read a chat it never read, and waits while it does', () => {
    const { actions, unmount } = renderChat();
    fireEvent.click(open('sentiment').getByRole('button', { name: 'Analyse sentiment' }));
    expect(actions.analyse).toHaveBeenCalledTimes(1);
    expect(within(section('sentiment')).queryByTestId('chat-sentiment-score')).not.toBeInTheDocument();
    unmount();
    renderChat({}, { actions: makeChatActions({ analysing: true }) });
    expect(open('sentiment').getByTestId('chat-sentiment-analyse')).toBeDisabled();
  });

  it('says the score, the mood, where it is going, how urgent, why and what to do, and reads it again', async () => {
    const { actions } = renderChat({ sentiment: makeSentiment({ advice: ['Send the slots', 'Offer a trial', 'Send the slots'] }) });
    expect(row('sentiment')).toHaveTextContent('SentimentPositive 72/100');
    const inside = open('sentiment');
    expect(inside.getByTestId('chat-sentiment-score')).toHaveTextContent('Positive 72/100');
    expect(inside.getByRole('progressbar', { name: 'Sentiment' })).toHaveAttribute('aria-valuenow', '72');
    for (const words of ['Improving', 'Low urgency', 'Happy', 'Curious', 'Keen to come on Sunday', 'Read fmt:2026-11-25T09:00:00.000Z']) expect(inside.getByText(words)).toBeInTheDocument();
    expect(inside.getByRole('heading', { level: 4, name: 'What to do' })).toBeInTheDocument();
    expect(inside.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Send the slots', 'Offer a trial']);
    await act(async () => {
      fireEvent.click(inside.getByRole('button', { name: 'Analyse again' }));
    });
    expect(actions.analyse).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['POSITIVE', 'Positive', 'success', 'UP', 'Improving', 'LOW', 'Low urgency', 'default'],
    ['NEUTRAL', 'Neutral', 'info', 'STEADY', 'Steady', 'MEDIUM', 'Medium urgency', 'warning'],
    ['NEGATIVE', 'Negative', 'error', 'DOWN', 'Getting worse', 'HIGH', 'High urgency', 'error'],
    ['MIXED', 'Mixed', 'warning', 'STEADY', 'Steady', 'HIGH', 'High urgency', 'error'],
  ] as const)('words and colours %s', (mood, moodWord, moodColor, trend, trendWord, urgency, urgencyWord, urgencyColor) => {
    renderChat({ sentiment: makeSentiment({ mood, score: 41, trend, urgency, emotions: [] }) });
    expect(row('sentiment')).toHaveTextContent(`Sentiment${moodWord} 41/100`);
    const inside = open('sentiment');
    const color = (name: string) => `MuiChip-color${name.charAt(0).toUpperCase()}${name.slice(1)}`;
    expect(inside.getByTestId('chat-sentiment-score')).toHaveClass(color(moodColor));
    expect(inside.getByText(trendWord)).toBeInTheDocument();
    expect(inside.getByText(urgencyWord).closest('.MuiChip-root')).toHaveClass(color(urgencyColor));
  });

  it('names every emotion', () => {
    renderChat({
      sentiment: makeSentiment({ emotions: ['HAPPY', 'EXCITED', 'CURIOUS', 'GRATEFUL', 'CALM', 'CONFUSED', 'WORRIED', 'DISAPPOINTED', 'FRUSTRATED', 'ANGRY'] }),
    });
    const inside = open('sentiment');
    for (const word of ['Happy', 'Excited', 'Curious', 'Grateful', 'Calm', 'Confused', 'Worried', 'Disappointed', 'Frustrated', 'Angry']) expect(inside.getByText(word)).toBeInTheDocument();
  });

  it('draws how it moved, oldest first, each point said in words', () => {
    renderChat({
      sentiment: makeSentiment({
        history: [
          { score: 0, at: '2026-11-23T09:00:00.000Z' },
          { score: 40, at: null },
          { score: 72, at: '2026-11-25T09:00:00.000Z' },
        ],
      }),
    });
    const inside = open('sentiment');
    expect(inside.getByText('How it moved')).toBeInTheDocument();
    const points = within(inside.getByTestId('chat-sentiment-history')).getAllByRole('listitem');
    expect(points.map((point) => point.getAttribute('aria-label')?.trim())).toEqual(['0 out of 100, fmt:2026-11-23T09:00:00.000Z', '40 out of 100,', '72 out of 100, fmt:2026-11-25T09:00:00.000Z']);
    // Zero is still a bar that can be pointed at.
    expect(points.map((point) => getComputedStyle(point).height)).toEqual(['4%', '40%', '72%']);
  });

  it('draws no movement from one read, and leaves out what it does not know', () => {
    renderChat({ sentiment: makeSentiment({ history: [{ score: 72, at: AT }], advice: [], read_at: null }) });
    const inside = open('sentiment');
    expect(inside.queryByTestId('chat-sentiment-history')).not.toBeInTheDocument();
    expect(inside.queryByText('What to do')).not.toBeInTheDocument();
    expect(inside.queryByText(/^Read /)).not.toBeInTheDocument();
  });
});

describe('the lead they are', () => {
  it('says nobody mapped them, and makes a pipeline lead of them', async () => {
    const { actions } = renderChat();
    const inside = open('lead');
    expect(inside.queryByTestId('chat-mapped-lead')).not.toBeInTheDocument();
    expect(inside.queryByTestId('chat-pipeline-lead')).not.toBeInTheDocument();
    expect(inside.queryByRole('button', { name: 'Remove mapping' })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(inside.getByRole('button', { name: 'Create lead from this conversation' }));
    });
    expect(actions.createLead).toHaveBeenCalledTimes(1);
  });

  it('links the lead they are mapped to with its page in the CRM, and who mapped it when', () => {
    renderChat({ mapped_lead: makeMappedLead() });
    expect(row('lead')).toHaveTextContent('Lead and mappingGrand Hall');
    const inside = open('lead');
    const link = inside.getByRole('link', { name: 'Venue lead: Grand Hall' });
    expect(link).toHaveAttribute('href', 'https://crm.duncit.com/venue-leads/v1');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(inside.getByText(`Mapped by Dee Em fmt:${AT}`)).toBeInTheDocument();
    expect(inside.queryByText('This person is not mapped to a lead yet.')).not.toBeInTheDocument();
  });

  it('says when it was matched by itself', () => {
    renderChat({ mapped_lead: makeMappedLead({ auto: true, by_name: '' }) });
    expect(open('lead').getByText(`Matched automatically fmt:${AT}`)).toBeInTheDocument();
  });

  it('shows only the kind of lead to somebody without a CRM seat, and lets them change nothing', () => {
    signIn('MARKETING_EDITOR');
    renderChat({ mapped_lead: makeMappedLead({ lead_id: null, name: '', image_url: '', url: null, at: null }) });
    expect(row('lead')).toHaveTextContent('Lead and mappingVenue lead');
    const inside = open('lead');
    const lead = inside.getByTestId('chat-mapped-lead');
    expect(within(lead).getByText('Venue lead')).toBeInTheDocument();
    expect(within(lead).queryByRole('link')).not.toBeInTheDocument();
    expect(lead).not.toHaveTextContent('Grand Hall');
    expect(inside.queryByTestId('chat-lead-map')).not.toBeInTheDocument();
    expect(inside.queryByTestId('chat-lead-unmap')).not.toBeInTheDocument();
    expect(inside.getByTestId('dm-create-lead')).toBeInTheDocument();
  });

  it('opens the mapping to change it, and closes it on Cancel', async () => {
    const { actions } = renderChat({ mapped_lead: makeMappedLead() });
    fireEvent.click(open('lead').getByRole('button', { name: 'Change lead' }));
    const dialog = await screen.findByRole('dialog', { name: 'Map Asha K to a lead' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(actions.map).not.toHaveBeenCalled();
  });

  it.each([
    ['profile', 'https://www.instagram.com/asha.k', 'https://www.instagram.com/asha.k is saved on the lead. Nothing already there is replaced.'],
    ['name where the network gave no profile', '', 'Asha K is saved on the lead. Nothing already there is replaced.'],
  ])('says what goes on the lead by their %s', async (_case, profile_url, words) => {
    renderChat({ participant: { external_id: 'p', username: 'asha.k', name: 'Asha K', avatar_url: '', profile_url } });
    fireEvent.click(open('lead').getByTestId('chat-lead-map'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Map Asha K to a lead' }));
    expect(dialog.getByRole('switch', { name: 'Add their profile to the lead' })).toHaveAccessibleDescription(words);
  });

  it('maps them from here', async () => {
    answerQuery(SOCIAL_CHAT_LEAD_OPTIONS, { data: { socialChatLeadOptions: [makeLeadOption({ type: 'HOST_LEAD', lead_id: 'h1', name: 'Ravi Jain' })] } });
    const { actions } = renderChat();
    fireEvent.click(open('lead').getByRole('button', { name: 'Map to a lead' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.mouseDown(dialog.getByRole('combobox', { name: 'Lead' }));
    fireEvent.click(await screen.findByRole('option', { name: /Ravi Jain/ }));
    fireEvent.click(dialog.getByTestId('lead-map-save'));
    await waitFor(() => expect(actions.map).toHaveBeenCalledWith({ type: 'HOST_LEAD', lead_id: 'h1', update_social: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('removes the mapping only once the person is sure', async () => {
    const { actions } = renderChat({ mapped_lead: makeMappedLead() });
    dialogsMock.confirm.mockResolvedValueOnce(false);
    const remove = open('lead').getByRole('button', { name: 'Remove mapping' });
    fireEvent.click(remove);
    await waitFor(() =>
      expect(dialogsMock.confirm).toHaveBeenCalledWith({
        title: 'Remove this mapping?',
        message: 'The chat is no longer tied to the lead and is not matched automatically again. The profile stays on the lead.',
        confirmLabel: 'Remove mapping',
        destructive: true,
      })
    );
    await waitFor(() => expect(remove).toBeEnabled());
    expect(actions.unmap).not.toHaveBeenCalled();
    fireEvent.click(remove);
    await waitFor(() => expect(actions.unmap).toHaveBeenCalledTimes(1));
  });

  it('holds its buttons while a mapping is being saved, and lead making while anything is', () => {
    renderChat({ mapped_lead: makeMappedLead() }, { actions: makeChatActions({ mapping: true, busy: true }) });
    const inside = open('lead');
    expect(inside.getByTestId('chat-lead-map')).toBeDisabled();
    expect(inside.getByTestId('chat-lead-unmap')).toBeDisabled();
    expect(inside.getByTestId('dm-create-lead')).toBeDisabled();
  });
});

describe('where they are in the pipeline', () => {
  const inPipeline = (over: Parameters<typeof makePipelineLead>[0] = {}): Partial<SocialConversation> => ({ marketing_lead_id: 'ml1', pipeline_lead: makePipelineLead(over) });

  it('says which pipeline and stage, from where and when, and that it has no page of its own yet', () => {
    renderChat(inPipeline());
    expect(row('lead')).toHaveTextContent('Lead and mappingIn the lead pipeline');
    const inside = open('lead');
    const lead = inside.getByTestId('chat-pipeline-lead');
    expect(lead).toHaveTextContent('Pipeline: Host. Stage: Replied.');
    expect(lead).toHaveTextContent('Added from Instagram fmt:2026-11-23T08:00:00.000Z');
    expect(lead).toHaveTextContent('In the Marketing lead pipeline only.');
    expect(inside.queryByTestId('chat-pipeline-link')).not.toBeInTheDocument();
    // Somebody in the pipeline already is not made a lead again.
    expect(inside.queryByTestId('dm-create-lead')).not.toBeInTheDocument();
  });

  it('links the CRM record they became, and does not add them twice', () => {
    renderChat(inPipeline({ created_at: null, crm_type: 'HOST_LEAD', crm_id: 'h1', crm_url: 'https://crm.duncit.com/host-leads/h1' }));
    const inside = open('lead');
    expect(inside.getByRole('link', { name: 'Open the Host lead in the CRM' })).toHaveAttribute('href', 'https://crm.duncit.com/host-leads/h1');
    expect(inside.queryByText(/In the Marketing lead pipeline only/)).not.toBeInTheDocument();
    expect(inside.queryByTestId('chat-add-to-crm')).not.toBeInTheDocument();
  });

  it('shows both the mapped lead and the pipeline, the mapped one on the closed row', () => {
    renderChat({ ...inPipeline(), mapped_lead: makeMappedLead() });
    expect(row('lead')).toHaveTextContent('Lead and mappingGrand Hall');
    const inside = open('lead');
    expect(inside.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual(['Mapped to', 'In the lead pipeline']);
  });

  it.each([
    ['VENUE', ['Venue lead']],
    ['HOST', ['Host lead']],
    ['BRAND', ['Ecomm lead']],
    ['ADVERTISER', ['Ecomm lead']],
    ['GENERAL', ['Venue lead', 'Host lead', 'Ecomm lead']],
  ] as const)('offers a %s lead the CRM records it may become', async (pipeline, kinds) => {
    renderChat(inPipeline({ pipeline }));
    const add = open('lead').getByRole('button', { name: 'Add to CRM' });
    expect(add).toHaveAttribute('aria-haspopup', 'menu');
    fireEvent.click(add);
    const menu = await screen.findByRole('menu', { name: 'Add to CRM' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(kinds);
    fireEvent.keyDown(menu, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(mutationOf(PROMOTE_MARKETING_LEAD)).not.toHaveBeenCalled();
  });

  it('offers an influencer nothing, and nobody without a CRM seat anything', () => {
    const { unmount } = renderChat(inPipeline({ pipeline: 'INFLUENCER' }));
    expect(open('lead').queryByTestId('chat-add-to-crm')).not.toBeInTheDocument();
    unmount();
    signIn('MARKETING_EDITOR');
    renderChat(inPipeline());
    expect(open('lead').queryByTestId('chat-add-to-crm')).not.toBeInTheDocument();
  });

  it('adds them to the CRM as the kind picked, says so, and reads the chat again', async () => {
    mutationOf(PROMOTE_MARKETING_LEAD).mockResolvedValue({ data: { promoteMarketingLeadToCrm: { id: 'ml1' } } });
    const { onChanged } = renderChat(inPipeline({ pipeline: 'GENERAL' }));
    fireEvent.click(open('lead').getByTestId('chat-add-to-crm'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Ecomm lead' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Lead added to the CRM.', 'success'));
    expect(mutationOf(PROMOTE_MARKETING_LEAD)).toHaveBeenCalledWith({ variables: { id: 'ml1', kind: 'ECOMM' } });
    expect(onChanged).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('says why the CRM refused, and changes nothing', async () => {
    mutationOf(PROMOTE_MARKETING_LEAD).mockRejectedValue(new Error('Add a city to the lead before promoting it to a venue lead.'));
    const { onChanged } = renderChat(inPipeline({ pipeline: 'VENUE' }));
    fireEvent.click(open('lead').getByTestId('chat-add-to-crm'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Venue lead' }));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Add a city to the lead before promoting it to a venue lead.', 'error'));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('waits while it is being added', () => {
    setMutationBusy(PROMOTE_MARKETING_LEAD, true);
    renderChat(inPipeline());
    expect(open('lead').getByTestId('chat-add-to-crm')).toBeDisabled();
  });
});

describe('the AI that answers', () => {
  it.each([
    ['switched off', makeAiReply({ at: AT, by_name: 'Dee Em' }), 'Off'],
    ['on', makeAiReply({ enabled: true, at: AT, by_name: 'Dee Em' }), 'AI answers'],
    ['paused', makeAiReply({ enabled: true, paused: true, pause_reason: 'LIMIT', at: AT, by_name: 'Dee Em' }), 'AI paused'],
  ])('says on the closed row that it is %s, and inside who switched it', (_case, ai_reply, words) => {
    renderChat({ ai_reply });
    expect(row('auto-reply')).toHaveTextContent(`AI auto-reply${words}`);
    expect(open('auto-reply').getByText(`Last switched by Dee Em fmt:${AT}.`)).toBeInTheDocument();
  });

  it.each([
    [0, '0 answers in the last 24 hours.'],
    [1, '1 answer in the last 24 hours.'],
    [12, '12 answers in the last 24 hours.'],
  ])('counts %i answers today, and names nobody who never switched it', (count, words) => {
    renderThread(makeThread({ ai_replies_today: count }));
    const inside = open('auto-reply');
    expect(inside.getByText(words)).toBeInTheDocument();
    expect(inside.queryByText(/Last switched/)).not.toBeInTheDocument();
  });
});

describe('the links sent', () => {
  const first = { id: 'sl1', url: 'https://duncit.com/pods/1', short_url: 'https://duncit.com/Ab1cd2EF', clicks: 3, last_clicked_at: AT };
  const second = { id: 'sl2', url: 'https://duncit.com/pods/2', short_url: 'https://duncit.com/Zz9yy8XX', clicks: 0, last_clicked_at: null };
  const gone = { id: 'sl3', url: 'https://duncit.com/pods/3', short_url: 'https://duncit.com/Gone0000', clicks: 9, last_clicked_at: AT };
  const messages: Partial<SocialMessage>[] = [
    { id: 'old', direction: 'OUT', links: [first] },
    { id: 'new', direction: 'OUT', links: [first, second] },
    { id: 'deleted', direction: 'OUT', links: [gone], deleted_at: AT },
  ];

  it('lists each once, the latest message’s first, with its clicks and when it was last opened', () => {
    renderMessages(messages);
    expect(row('links')).toHaveTextContent('Tracked linksLinks: 2 · Clicks: 3');
    const inside = open('links');
    expect(inside.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['https://duncit.com/Ab1cd2EF', 'https://duncit.com/Zz9yy8XX']);
    expect(inside.getByTestId('chat-link-sl1')).toHaveTextContent(`https://duncit.com/pods/13 link clicks. Last opened fmt:${AT}.`);
    expect(inside.getByTestId('chat-link-sl2')).toHaveTextContent('0 link clicks. Not opened yet.');
  });

  it('opens who clicked one, from the latest message that carries it, and closes it', async () => {
    answerQuery(SOCIAL_CHAT_LINK_INSIGHTS, { data: { socialChatLinkInsights: [makeInsight()] } });
    renderMessages(messages);
    fireEvent.click(open('links').getByTestId('chat-link-insights-sl1'));
    const dialog = await screen.findByTestId('chat-insights');
    expect(queryOptions.get(SOCIAL_CHAT_LINK_INSIGHTS)?.variables).toEqual({ message_id: 'new' });
    expect(within(dialog).getByTestId('chat-insight-sl1')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('chat-insights')).not.toBeInTheDocument());
  });

  it('takes nothing from a deleted message', () => {
    const built = messages.map((message) => makeDmMessage(message));
    expect(sharedLinks(built).map(({ id, messageId }) => [id, messageId])).toEqual([
      ['sl1', 'new'],
      ['sl2', 'new'],
    ]);
  });
});

describe('the files and places shared', () => {
  const messages: Partial<SocialMessage>[] = [
    {
      id: 'theirs',
      direction: 'IN',
      sent_at: AT,
      attachments: [
        { type: 'image', url: 'https://cdn/court.jpg', name: 'Court.jpg' },
        { type: 'video', url: 'https://cdn/clip.mp4', name: '' },
        { type: 'image', url: '', name: 'expired.jpg' },
      ],
    },
    {
      id: 'ours',
      direction: 'OUT',
      sent_at: null,
      attachments: [
        { type: 'sticker', url: 'https://cdn/s.png', name: '' },
        { type: 'image/png', url: 'https://cdn/p.png', name: 'Plan.png' },
        { type: 'file', url: 'https://cdn/menu.pdf', name: 'Menu.pdf' },
      ],
    },
    { id: 'named', direction: 'OUT', location: { latitude: 12.9, longitude: 77.6, label: 'HSR Court' } },
    { id: 'bare', direction: 'IN', location: { latitude: 1, longitude: 2, label: '' } },
    {
      id: 'gone',
      direction: 'OUT',
      deleted_at: AT,
      attachments: [{ type: 'image', url: 'https://cdn/gone.jpg', name: 'Gone.jpg' }],
      location: { latitude: 9, longitude: 9, label: 'Gone' },
    },
  ];

  it('shows the pictures, links the other files, and opens each place on a map', () => {
    renderMessages(messages);
    expect(row('files')).toHaveTextContent('Images and filesImages: 3 · Others: 4');
    const inside = open('files');
    expect(inside.getAllByRole('img').map((picture) => [picture.getAttribute('src'), picture.getAttribute('alt')?.trim()])).toEqual([
      ['https://cdn/s.png', 'Attachment (sticker), sent by us'],
      ['https://cdn/p.png', 'Plan.png, sent by us'],
      ['https://cdn/court.jpg', `Court.jpg, sent by them fmt:${AT}`],
    ]);
    expect(inside.getByTestId('chat-file-ours:2')).toHaveTextContent('Menu.pdf, sent by us');
    expect(inside.getByTestId('chat-file-ours:2')).toHaveAttribute('href', 'https://cdn/menu.pdf');
    expect(inside.getByTestId('chat-file-theirs:1')).toHaveTextContent(`Attachment (video), sent by them fmt:${AT}`);
    expect(inside.getByRole('link', { name: 'HSR Court' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=12.9,77.6');
    expect(inside.getByRole('link', { name: 'Location (1,2)' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=1,2');
    for (const link of inside.getAllByRole('link')) expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(section('files')).not.toHaveTextContent('Gone');
  });

  it('shows places alone, with no pictures', () => {
    renderMessages([{ id: 'p', location: { latitude: 1, longitude: 2, label: 'Park' } }]);
    expect(row('files')).toHaveTextContent('Images: 0 · Others: 1');
    const inside = open('files');
    expect(inside.queryByRole('img')).not.toBeInTheDocument();
    expect(inside.getByRole('link', { name: 'Park' })).toBeInTheDocument();
  });

  it('keeps the latest first, and leaves out a file the network no longer serves and a deleted message', () => {
    const built = messages.map((message) => makeDmMessage(message));
    expect(sharedFiles(built).map(({ key, ours }) => [key, ours])).toEqual([
      ['ours:0', true],
      ['ours:1', true],
      ['ours:2', true],
      ['theirs:0', false],
      ['theirs:1', false],
    ]);
    expect(sharedPlaces(built).map(({ key }) => key)).toEqual(['bare', 'named']);
  });
});
