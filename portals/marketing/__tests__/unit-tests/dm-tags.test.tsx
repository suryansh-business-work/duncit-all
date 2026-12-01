import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { makeAiReply, makeConversation, makeMappedLead, makePipelineLead } from '../mocks';

vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({
    formatTime: (d: string) => `at:${d.slice(11, 16)}`,
    dayKey: (d?: Date | string | null) => (d ? (typeof d === 'string' ? d : d.toISOString()).slice(0, 10) : ''),
    dayLabel: (d?: string | null) => (d ? `day:${d.slice(0, 10)}` : ''),
    now: () => new Date('2026-11-24T12:00:00.000Z'),
  }),
}));

import ChatListItem from '../../src/pages/direct-messages/chat/ChatListItem';
import { avatarOf } from '../../src/pages/direct-messages/copy';
import type { SocialChatLeadType, SocialConversation } from '../../src/pages/inbox-page/dm.queries';

/** A chat in the list. */
const renderRow = (over: Partial<SocialConversation> = {}) => {
  const onOpen = vi.fn();
  renderWithProviders(<ChatListItem chat={makeConversation({ unread_count: 0, ...over })} selected={false} onOpen={onOpen} />);
  return { row: screen.getByTestId('chat-row-dm1'), onOpen };
};
const leadTag = () => screen.queryByTestId('chat-lead-tag');
const aiTag = () => screen.queryByTestId('chat-ai-tag');
/** What a tag says on a long look at it. */
const tipOf = async (tag: HTMLElement | null) => {
  if (!tag) throw new Error('No tag.');
  act(() => {
    fireEvent.mouseOver(tag);
  });
  return (await screen.findByRole('tooltip')).textContent;
};

describe('whose lead a chat is, in the list', () => {
  it.each([
    ['VENUE_LEAD', 'Venue lead'],
    ['HOST_LEAD', 'Host lead'],
    ['ECOMM_LEAD', 'Ecomm lead'],
    ['CREATOR_LEAD', 'Creator lead'],
    ['COMMUNITY_LEAD', 'Community lead'],
    ['WA_LEAD', 'WhatsApp lead'],
  ] as const satisfies readonly (readonly [SocialChatLeadType, string])[])('marks a chat mapped to a %s', async (type, label) => {
    renderRow({ mapped_lead: makeMappedLead({ type }) });
    expect(leadTag()).toHaveTextContent(label);
    expect(leadTag()).toHaveClass('MuiChip-colorSuccess');
    expect(await tipOf(leadTag())).toBe(`${label}: Grand Hall`);
  });

  it('says it was matched automatically on a longer look', async () => {
    renderRow({ mapped_lead: makeMappedLead({ auto: true, by_name: '' }) });
    expect(await tipOf(leadTag())).toBe('Venue lead: Grand Hall, matched automatically');
  });

  it('says only the kind to somebody without a CRM seat', async () => {
    renderRow({ mapped_lead: makeMappedLead({ lead_id: null, name: '', image_url: '', url: null }) });
    expect(leadTag()).toHaveTextContent('Venue lead');
    expect(await tipOf(leadTag())).toBe('Venue lead');
  });

  it('marks a chat whose person is in the pipeline', () => {
    renderRow({ marketing_lead_id: 'ml1', pipeline_lead: makePipelineLead(), ig_lead_id: 'ig1' });
    expect(leadTag()).toHaveTextContent('In the lead pipeline');
    expect(leadTag()).toHaveClass('MuiChip-colorInfo');
  });

  it('marks a chat whose person is an Instagram lead', () => {
    renderRow({ ig_lead_id: 'ig1' });
    expect(leadTag()).toHaveTextContent('Instagram lead');
  });

  it('says the mapped lead before the pipeline and the Instagram lead, and one tag only', () => {
    renderRow({ mapped_lead: makeMappedLead(), pipeline_lead: makePipelineLead(), ig_lead_id: 'ig1' });
    expect(screen.getAllByTestId('chat-lead-tag')).toHaveLength(1);
    expect(leadTag()).toHaveTextContent('Venue lead');
  });

  it('has no tag for somebody who is no lead', () => {
    renderRow();
    expect(leadTag()).not.toBeInTheDocument();
    expect(aiTag()).not.toBeInTheDocument();
  });
});

describe('whether the AI answers a chat, in the list', () => {
  it('says it answers', () => {
    renderRow({ ai_reply: makeAiReply({ enabled: true }) });
    expect(aiTag()).toHaveTextContent('AI answers');
    expect(aiTag()).not.toHaveClass('MuiChip-colorWarning');
  });

  it('warns that it is paused and waits for a person', () => {
    renderRow({ ai_reply: makeAiReply({ enabled: true, paused: true, pause_reason: 'HUMAN_ASKED' }) });
    expect(aiTag()).toHaveTextContent('AI paused');
    expect(aiTag()).toHaveClass('MuiChip-colorWarning');
  });

  it('says nothing once it is switched off, paused before or not', () => {
    renderRow({ ai_reply: makeAiReply({ enabled: false, paused: true, pause_reason: 'LIMIT' }) });
    expect(aiTag()).not.toBeInTheDocument();
  });

  it('stands beside the score and the lead, and the row still opens the chat', () => {
    const { row, onOpen } = renderRow({ chat_score: 86, chat_label: 'HOT_LEAD', mapped_lead: makeMappedLead(), ai_reply: makeAiReply({ enabled: true }) });
    expect(within(row).getByTestId('chat-score')).toHaveTextContent('Hot lead 86/100');
    expect(within(row).getByTestId('chat-lead-tag')).toBeInTheDocument();
    expect(within(row).getByTestId('chat-ai-tag')).toBeInTheDocument();
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith('dm1');
  });
});

describe('the picture of a chat', () => {
  const bare = { external_id: 'p', username: 'asha.k', name: 'Asha K', avatar_url: '', profile_url: '' };

  it('is the person’s own', () => {
    const { row } = renderRow({ mapped_lead: makeMappedLead() });
    expect(row.querySelector('img')).toHaveAttribute('src', 'https://cdn/asha.jpg');
  });

  it('is their lead’s where the network keeps its own to itself', () => {
    const { row } = renderRow({ participant: bare, mapped_lead: makeMappedLead() });
    expect(row.querySelector('img')).toHaveAttribute('src', 'https://cdn/hall.jpg');
  });

  it('is none where neither has one', () => {
    const { row } = renderRow({ participant: bare, mapped_lead: makeMappedLead({ image_url: '' }) });
    expect(row.querySelector('img')).toBeNull();
    expect(avatarOf(makeConversation({ participant: bare }))).toBeUndefined();
  });
});
