import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, mountReputation, q, reply, sentAs, serverError, VENUE, type ScriptedResult, type SentOperation } from './reputationFixtures';
import type { ScriptedAnswer } from '../pos/scriptedLink';

const repliesAnswer = (replies: Record<string, unknown>[]) => q({ venueReviewReplies: replies });

const open = (answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = []) =>
  mountReputation({ sent, sectionTab: { value: 'approvals', onChange: vi.fn() }, answers: { VenueReputationReplies: repliesAnswer([reply()]), ...answers } });

const row = async () => screen.findByTestId('reputation-reply');

describe('Approvals: the replies and where they stand', () => {
  it('lists the replies waiting for approval first, with who drafted them and when', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    const card = await row();
    expect(card).toHaveTextContent('Waiting for approval');
    expect(card).toHaveTextContent('Drafted with AI');
    expect(card).toHaveTextContent('16 Dec 2026');
    expect(card).toHaveTextContent('13:30');
    expect(card).toHaveTextContent('Thank you, Meera!');
    expect(within(card).getByRole('button', { name: 'Approve and post' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Discard' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Show' })).toHaveTextContent('Waiting for approval');
    expect(sentAs(sent, 'VenueReputationReplies')).toEqual([{ venue_id: VENUE, status: 'PENDING_APPROVAL' }]);
  });

  it('reads posted replies when asked, with nothing left to decide and Google’s refusal shown', async () => {
    const sent: SentOperation[] = [];
    open(
      {
        VenueReputationReplies: (variables) =>
          variables.status === 'PUBLISHED'
            ? repliesAnswer([reply({ status: 'PUBLISHED', ai_drafted: false, created_at: null, publish_error: 'Review was deleted' })])
            : repliesAnswer([reply()]),
      },
      sent,
    );
    await row();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Show' }));
    fireEvent.click(screen.getByRole('option', { name: 'Posted on Google' }));
    await waitFor(() => expect(screen.getByTestId('reputation-reply')).toHaveTextContent('Posted on Google'));
    const card = screen.getByTestId('reputation-reply');
    expect(card).not.toHaveTextContent('Drafted with AI');
    expect(card).not.toHaveTextContent('2026');
    expect(within(card).getByTestId('reputation-reply-publish-error')).toHaveTextContent('Google did not accept it: Review was deleted');
    expect(within(card).queryByRole('button')).toBeNull();
    expect(sentAs(sent, 'VenueReputationReplies').at(-1)).toEqual({ venue_id: VENUE, status: 'PUBLISHED' });
  });

  it('says when nothing is waiting', async () => {
    open({ VenueReputationReplies: repliesAnswer([]) });
    expect(await screen.findByText('No replies are waiting for approval.')).toBeInTheDocument();
  });

  it('shows a failed read with Try again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Replies are down');
    open({ VenueReputationReplies: () => answer });
    const alert = await screen.findByTestId('reputation-replies-error');
    expect(alert).toHaveTextContent('Replies are down');
    answer = repliesAnswer([reply()]);
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await row()).toHaveTextContent('Thank you, Meera!');
  });
});

describe('Approvals: deciding', () => {
  it('posts the reply on Google only after the venue confirms', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationApproveReply: m({ approveVenueReviewReply: reply({ status: 'PUBLISHED' }) }) }, sent);
    const card = await row();
    fireEvent.click(within(card).getByRole('button', { name: 'Approve and post' }));
    const ask = await screen.findByRole('dialog', { name: 'Post this reply on Google?' });
    expect(ask).toHaveTextContent('It will be public on Google under your business name.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'VenueReputationApproveReply')).toHaveLength(0);
    fireEvent.click(within(card).getByRole('button', { name: 'Approve and post' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve and post' }));
    expect(await screen.findByText('Reply posted on Google.')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationApproveReply')).toEqual([{ venue_id: VENUE, reply_id: 'reply-1' }]);
    await waitFor(() => expect(sentAs(sent, 'VenueReputationReplies').length).toBeGreaterThan(1));
  });

  it('says Duncit staff cannot approve when the server refuses with FORBIDDEN', async () => {
    open({ VenueReputationApproveReply: serverError('FORBIDDEN', 'Forbidden') });
    const card = await row();
    fireEvent.click(within(card).getByRole('button', { name: 'Approve and post' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve and post' }));
    expect(await within(card).findByTestId('reputation-reply-error')).toHaveTextContent('Only the venue can approve a reply. Duncit staff cannot post on your behalf.');
    expect(screen.queryByText('Reply posted on Google.')).toBeNull();
  });

  it('shows Google’s own words when posting fails for another reason', async () => {
    open({ VenueReputationApproveReply: serverError('GOOGLE_UNAVAILABLE', 'Google is not answering') });
    const card = await row();
    fireEvent.click(within(card).getByRole('button', { name: 'Approve and post' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve and post' }));
    expect(await within(card).findByTestId('reputation-reply-error')).toHaveTextContent('Google is not answering');
  });

  it('discards a reply without asking, and says so', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationRejectReply: m({ rejectVenueReviewReply: reply({ status: 'REJECTED' }) }) }, sent);
    fireEvent.click(within(await row()).getByRole('button', { name: 'Discard' }));
    expect(await screen.findByText('Reply discarded.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sentAs(sent, 'VenueReputationRejectReply')).toEqual([{ venue_id: VENUE, reply_id: 'reply-1' }]);
  });

  it('shows why a discard was refused', async () => {
    open({ VenueReputationRejectReply: serverError('NOT_FOUND', 'That reply is gone') });
    const card = await row();
    fireEvent.click(within(card).getByRole('button', { name: 'Discard' }));
    expect(await within(card).findByTestId('reputation-reply-error')).toHaveTextContent('That reply is gone');
    expect(screen.queryByText('Reply discarded.')).toBeNull();
  });
});
