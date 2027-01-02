import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { feedback, feedbackAnswer, m, mountReputation, REPUTATION, sentAs, serverError, settingsAnswer, VENUE, type ScriptedResult, type SentOperation } from './reputationFixtures';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import type { VenueSmartFlagKey } from '@duncit/utils';

const open = (answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = [], flags?: VenueSmartFlagKey[]) =>
  mountReputation({ sent, flags, sectionTab: { value: 'feedback', onChange: vi.fn() }, answers: { VenueReputationOwnerFeedback: feedbackAnswer(), ...answers } });

const item = async () => screen.findByTestId('reputation-feedback-item');
/** The list's own Complaint filter: the first Complaint box on the page (each complaint's form has its own). */
const complaintFilter = () => screen.getAllByRole('combobox', { name: 'Complaint' })[0];
const pick = (box: HTMLElement, option: string) => {
  fireEvent.mouseDown(box);
  fireEvent.click(screen.getByRole('option', { name: option }));
};

describe('Duncit feedback: what each guest said', () => {
  it('shows the guest’s first name, stars, details, words, themes, consent and the complaint with its notes', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    const card = await item();
    expect(within(card).getByRole('heading', { name: 'Ravi' })).toBeInTheDocument();
    expect(card).toHaveTextContent('12 Dec 2026');
    expect(within(card).getByRole('img', { name: '2 stars' })).toBeInTheDocument();
    expect(card).toHaveTextContent('Service: 2 stars');
    expect(card).toHaveTextContent('Waited long');
    expect(card).toHaveTextContent('Slow service');
    expect(card).toHaveTextContent('parking');
    expect(card).toHaveTextContent('Happy to be contacted');
    expect(within(card).getByTestId('reputation-feedback-flag')).toHaveTextContent('Complaint');
    const complaint = within(card).getByTestId('reputation-complaint');
    expect(complaint).toHaveTextContent('Open');
    const notes = within(complaint).getByTestId('reputation-complaint-notes');
    expect(notes).toHaveTextContent('Called the guest · Asha · 13 Dec 2026');
    expect(notes).toHaveTextContent('15:30');
    expect(notes).toHaveTextContent('Waiting to hear back');
    expect(notes).not.toHaveTextContent('Waiting to hear back ·');
    expect(sentAs(sent, 'VenueReputationOwnerFeedback')).toEqual([{ venue_id: VENUE, rating: null, complaint: null, page: 1 }]);
    expect(screen.queryByTestId('reputation-feedback-page')).toBeNull();
  });

  it('shows a bare rating as Guest, with no date, details, words or complaint', async () => {
    open({
      VenueReputationOwnerFeedback: feedbackAnswer([
        feedback({ customer_name: '', created_at: null, categories: [], comment: '', tags: [], follow_up_consent: false, complaint: null, overall: 5 }),
      ]),
    });
    const card = await item();
    expect(within(card).getByRole('heading', { name: 'Guest' })).toBeInTheDocument();
    expect(card).not.toHaveTextContent('2026');
    expect(card).not.toHaveTextContent('Service');
    expect(card).toHaveTextContent('Did not ask to be contacted');
    expect(within(card).queryByTestId('reputation-feedback-flag')).toBeNull();
    expect(within(card).queryByTestId('reputation-complaint')).toBeNull();
  });

  it('shows a resolved complaint with no notes yet', async () => {
    open({ VenueReputationOwnerFeedback: feedbackAnswer([feedback({ complaint: { status: 'RESOLVED', assignee: 'Asha', notes: [] } })]) });
    const complaint = within(await item()).getByTestId('reputation-complaint');
    expect(complaint).toHaveTextContent('Resolved');
    expect(within(complaint).queryByTestId('reputation-complaint-notes')).toBeNull();
    expect(within(complaint).getByRole('textbox', { name: /Assigned to/ })).toHaveValue('Asha');
  });

  it('says when there is no feedback', async () => {
    open({ VenueReputationOwnerFeedback: feedbackAnswer([]) });
    expect(await screen.findByText('No Duncit feedback yet.')).toBeInTheDocument();
  });

  it('shows a failed read with Try again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Feedback is down');
    open({ VenueReputationOwnerFeedback: () => answer });
    const alert = await screen.findByTestId('reputation-feedback-list-error');
    expect(alert).toHaveTextContent('Feedback is down');
    answer = feedbackAnswer();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await item()).toHaveTextContent('Waited long');
  });
});

describe('Duncit feedback: filters and pages', () => {
  it('pages through 20 at a time, and a new filter starts again from page 1', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationOwnerFeedback: (variables) => feedbackAnswer([feedback({ id: `fb-${String(variables.page)}` })], 45, Number(variables.page)) }, sent);
    await item();
    const pager = screen.getByRole('navigation', { name: 'Page 1 of 3' });
    expect(within(pager).getByRole('button', { name: 'Previous' })).toBeDisabled();
    fireEvent.click(within(pager).getByRole('button', { name: 'Next' }));
    expect(await screen.findByTestId('reputation-feedback-page')).toHaveTextContent('Page 2 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByTestId('reputation-feedback-page')).toHaveTextContent('Page 3 of 3'));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    await waitFor(() => expect(screen.getByTestId('reputation-feedback-page')).toHaveTextContent('Page 2 of 3'));
    pick(screen.getByRole('combobox', { name: 'Stars' }), '2 stars');
    await waitFor(() => expect(sentAs(sent, 'VenueReputationOwnerFeedback').at(-1)).toEqual({ venue_id: VENUE, rating: 2, complaint: null, page: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByTestId('reputation-feedback-page')).toHaveTextContent('Page 2 of 3'));
    pick(complaintFilter(), 'In progress');
    await waitFor(() => expect(sentAs(sent, 'VenueReputationOwnerFeedback').at(-1)).toEqual({ venue_id: VENUE, rating: 2, complaint: 'IN_PROGRESS', page: 1 }));
  });
});

describe('Duncit feedback: working on a complaint', () => {
  it('moves the complaint on with a new note, says so, and clears the note once it is saved', async () => {
    const sent: SentOperation[] = [];
    const notes = [
      { text: 'Called the guest', by: 'Asha', at: '2026-12-13T10:00:00.000Z' },
      { text: 'Waiting to hear back', by: '', at: null },
    ];
    const saved = feedback({ complaint: { status: 'IN_PROGRESS', assignee: 'Asha', notes: [...notes, { text: 'Offered a free chai', by: 'Owner', at: '2026-12-14T10:00:00.000Z' }] } });
    open({ VenueReputationUpdateComplaint: m({ updateVenueComplaint: saved }) }, sent);
    const complaint = within(await item()).getByTestId('reputation-complaint');
    pick(within(complaint).getByRole('combobox', { name: 'Complaint' }), 'In progress');
    fireEvent.change(within(complaint).getByRole('textbox', { name: /Assigned to/ }), { target: { value: ' Asha ' } });
    fireEvent.change(within(complaint).getByRole('textbox', { name: /Internal note/ }), { target: { value: 'Offered a free chai' } });
    fireEvent.click(within(complaint).getByRole('button', { name: 'Update complaint' }));
    expect(await screen.findByText('Complaint updated.')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationUpdateComplaint')).toEqual([
      { venue_id: VENUE, feedback_id: 'fb-1', input: { status: 'IN_PROGRESS', assignee: 'Asha', note: 'Offered a free chai' } },
    ]);
    await waitFor(() => expect(within(complaint).getByTestId('reputation-complaint-notes')).toHaveTextContent('Offered a free chai · Owner'));
    expect(within(complaint).getByRole('textbox', { name: /Internal note/ })).toHaveValue('');
  });

  it('sends no note when none was written', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationUpdateComplaint: m({ updateVenueComplaint: feedback() }) }, sent);
    const complaint = within(await item()).getByTestId('reputation-complaint');
    fireEvent.change(within(complaint).getByRole('textbox', { name: /Internal note/ }), { target: { value: '   ' } });
    fireEvent.click(within(complaint).getByRole('button', { name: 'Update complaint' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationUpdateComplaint')).toEqual([{ venue_id: VENUE, feedback_id: 'fb-1', input: { status: 'OPEN', assignee: '' } }]));
  });

  it('shows why the server refused the change', async () => {
    open({ VenueReputationUpdateComplaint: serverError('FORBIDDEN', 'You cannot change this complaint') });
    const complaint = within(await item()).getByTestId('reputation-complaint');
    fireEvent.click(within(complaint).getByRole('button', { name: 'Update complaint' }));
    expect(await within(complaint).findByTestId('reputation-complaint-error')).toHaveTextContent('You cannot change this complaint');
    expect(screen.queryByText('Complaint updated.')).toBeNull();
  });

  it('asks AI for next steps and shows them with the reminder to check them', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationSuggestResolution: m({ suggestVenueComplaintResolution: 'Call Ravi today.\nOffer a visit on the house.' }) }, sent);
    const complaint = within(await item()).getByTestId('reputation-complaint');
    fireEvent.click(within(complaint).getByRole('button', { name: 'Suggest next steps with AI' }));
    const suggestion = await within(complaint).findByTestId('reputation-complaint-suggestion');
    expect(suggestion).toHaveTextContent('Suggested next steps');
    expect(suggestion).toHaveTextContent('Call Ravi today.');
    expect(suggestion).toHaveTextContent('AI suggestions can be wrong. Check them before acting.');
    expect(sentAs(sent, 'VenueReputationSuggestResolution')).toEqual([{ venue_id: VENUE, feedback_id: 'fb-1' }]);
  });

  it('shows nothing new when AI has no next step to offer', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationSuggestResolution: m({ suggestVenueComplaintResolution: '' }) }, sent);
    const complaint = within(await item()).getByTestId('reputation-complaint');
    fireEvent.click(within(complaint).getByRole('button', { name: 'Suggest next steps with AI' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationSuggestResolution')).toHaveLength(1));
    await waitFor(() => expect(within(complaint).getByRole('button', { name: 'Suggest next steps with AI' })).toBeEnabled());
    expect(within(complaint).queryByTestId('reputation-complaint-suggestion')).toBeNull();
    expect(within(complaint).queryByTestId('reputation-complaint-error')).toBeNull();
  });

  it('shows why AI could not suggest', async () => {
    open({ VenueReputationSuggestResolution: serverError('AI_LIMIT', 'AI limit reached for today') });
    const complaint = within(await item()).getByTestId('reputation-complaint');
    fireEvent.click(within(complaint).getByRole('button', { name: 'Suggest next steps with AI' }));
    expect(await within(complaint).findByTestId('reputation-complaint-error')).toHaveTextContent('AI limit reached for today');
  });

  it.each([
    ['the AI flag is off', [REPUTATION], settingsAnswer()],
    ['the venue switched AI off', undefined, settingsAnswer({ ai_enabled: false })],
  ])('offers no AI next steps while %s', async (_why, flags, venueSettings) => {
    open({ VenueReputationSettings: venueSettings }, [], flags);
    const complaint = within(await item()).getByTestId('reputation-complaint');
    expect(within(complaint).queryByRole('button', { name: 'Suggest next steps with AI' })).toBeNull();
  });
});
