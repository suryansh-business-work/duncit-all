import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime } from '@duncit/app-settings';
import { NotetakerMeetingPage } from '../src';
import NotetakerMeetingDetail from '../src/detail/NotetakerMeetingDetail';
import {
  CANCEL_NOTETAKER_MEETING,
  DELETE_NOTETAKER_MEETING,
  JOIN_NOTETAKER_NOW,
  NOTETAKER_EXPORT,
  NOTETAKER_MEETING,
  NOTETAKER_TRANSCRIPT,
  OPEN_NOTETAKER_RECORDING,
  REGENERATE_NOTETAKER_NOTES,
  RETRY_NOTETAKER_MEETING,
  REVIEW_NOTETAKER_NOTES,
  STOP_NOTETAKER_MEETING,
  UPDATE_NOTETAKER_NOTES,
  type NotetakerMeetingDetail as Meeting,
} from '../src/operations';
import { answer, asked, busy, client, mutationOf, polling, resetApollo } from './hooks-mock';
import { en, renderWithProviders } from './testkit';
import { detail } from './fixtures';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
const download = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (load) => ({ ...(await load<object>()), downloadTextFile: download }));

beforeEach(() => {
  resetApollo();
  download.mockReset();
});

const showMeeting = (over: Partial<Meeting> = {}, route = '/notetaker/m1') => {
  answer(NOTETAKER_MEETING, { data: { notetakerMeeting: detail(over) } });
  return renderWithProviders(<NotetakerMeetingDetail id="m1" />, { route });
};
const button = (key: string) => screen.getByRole('button', { name: en(key) });
const noButton = (key: string) => expect(screen.queryByRole('button', { name: en(key) })).not.toBeInTheDocument();

describe('NotetakerMeetingDetail', () => {
  it('shows a finished meeting: its state, who and when, and the summary first', () => {
    showMeeting();
    expect(asked.get(NOTETAKER_MEETING)?.variables).toEqual({ id: 'm1' });
    expect(screen.getByRole('heading', { name: 'Cafe Aroma walkthrough' })).toBeInTheDocument();
    const header = screen.getByTestId('notetaker-detail-header');
    expect(within(header).getByText(en('notetaker.status.COMPLETED'))).toBeInTheDocument();
    expect(within(header).getByText(en('notetaker.notesStatus.READY'))).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'https://meet.google.com/abc-defg-hij' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(header).getByText(en('notetaker.detail.admittedAt', { vars: { time: formatDateTime('2026-12-22T09:02:00.000Z') } }))).toBeInTheDocument();
    expect(within(header).getByText('31m')).toBeInTheDocument();
    expect(within(header).getByText('Cafe Aroma')).toBeInTheDocument();
    expect(within(header).getByText(en('notetaker.language.mixed'))).toBeInTheDocument();
    expect(within(header).getByText(en('notetaker.detail.progress', { vars: { done: 6, total: 6 } }))).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: en('notetaker.tab.summary') })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('notetaker-notes-form')).toBeInTheDocument();
    expect(polling.start).not.toHaveBeenCalled();
  });

  it('shows dashes and "not" for what has not happened, and why it failed', () => {
    showMeeting({
      status: 'FAILED',
      admitted_at: null,
      scheduled_at: null,
      started_at: null,
      ended_at: null,
      duration_seconds: null,
      participants: null,
      owner_name: '',
      link: null,
      language: '',
      consent_confirmed_by: '',
      segments_total: 0,
      failure_reason: 'Nobody admitted the bot.',
      notes_error: 'The model timed out.',
    });
    const header = screen.getByTestId('notetaker-detail-header');
    expect(within(header).getByText(en('notetaker.detail.notAdmitted'))).toBeInTheDocument();
    expect(within(header).getByText(en('notetaker.detail.noConsent'))).toBeInTheDocument();
    expect(within(header).getByText(en('notetaker.language.default'))).toBeInTheDocument();
    expect(within(header).getAllByText('—')).toHaveLength(7);
    expect(within(header).getByText(`${en('notetaker.detail.failure')}: Nobody admitted the bot.`)).toBeInTheDocument();
    expect(within(header).getByText(`${en('notetaker.detail.notesError')}: The model timed out.`)).toBeInTheDocument();
    expect(within(header).queryByText(en('notetaker.detail.progress', { vars: { done: 6, total: 6 } }))).not.toBeInTheDocument();
  });

  it('says who reviewed it, and that it was saved to the lead', () => {
    showMeeting({ reviewed_by: 'Aman', reviewed_at: '2026-12-22T11:00:00.000Z', crm_activity_id: 'act-1' });
    expect(screen.getByText(en('notetaker.detail.reviewedBy', { vars: { name: 'Aman', time: formatDateTime('2026-12-22T11:00:00.000Z') } }))).toBeInTheDocument();
    expect(screen.getByText(en('notetaker.detail.savedToCrm'))).toBeInTheDocument();
    noButton('notetaker.actions.reviewSave');
  });

  it('says it was reviewed without saving to the lead, with a dash for an unknown time', () => {
    showMeeting({ reviewed_by: 'Aman', reviewed_at: null });
    expect(screen.getByText(en('notetaker.detail.reviewedBy', { vars: { name: 'Aman', time: '—' } }))).toBeInTheDocument();
    expect(screen.queryByText(en('notetaker.detail.savedToCrm'))).not.toBeInTheDocument();
  });

  it('re-reads every 5 seconds while the bot is in the call, and stops when it leaves the page', () => {
    const { unmount } = showMeeting({ status: 'RECORDING' });
    expect(polling.start).toHaveBeenCalledWith(5000);
    unmount();
    expect(polling.stop).toHaveBeenCalled();
  });

  it('shows the server’s error when the meeting could not be read, and no meeting', () => {
    answer(NOTETAKER_MEETING, { error: new Error('Not yours.') });
    renderWithProviders(<NotetakerMeetingDetail id="m1" />);
    expect(screen.getByText(/Not yours\./)).toBeInTheDocument();
    expect(screen.queryByTestId('notetaker-detail-actions')).not.toBeInTheDocument();
  });

  it('shows it is loading before the meeting comes', () => {
    answer(NOTETAKER_MEETING, { loading: true });
    renderWithProviders(<NotetakerMeetingDetail id="m1" />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    expect(screen.queryByTestId('notetaker-detail-header')).not.toBeInTheDocument();
  });

  it('goes back to the console it came from', async () => {
    answer(NOTETAKER_MEETING, { data: { notetakerMeeting: detail() } });
    renderWithProviders(<NotetakerMeetingDetail id="m1" basePath="/crm/notetaker" />, { route: '/crm/notetaker/m1' });
    await userEvent.click(screen.getByRole('link', { name: en('notetaker.actions.back') }).closest('a') ?? screen.getByText(en('notetaker.actions.back')));
    expect(screen.getByTestId('location')).toHaveTextContent('/crm/notetaker');
  });

  it('reads the meeting the address names', () => {
    answer(NOTETAKER_MEETING, { data: { notetakerMeeting: detail({ id: 'm7' }) } });
    renderWithProviders(<NotetakerMeetingPage />, { route: '/notetaker/m7', path: '/notetaker/:id' });
    expect(asked.get(NOTETAKER_MEETING)?.variables).toEqual({ id: 'm7' });
  });

  it('reads no meeting when the address names none', () => {
    renderWithProviders(<NotetakerMeetingPage basePath="/x" />, { route: '/x' });
    expect(asked.get(NOTETAKER_MEETING)?.variables).toEqual({ id: '' });
  });
});

describe('the recording', () => {
  const link = (url: string) => mutationOf(OPEN_NOTETAKER_RECORDING).mockResolvedValueOnce({ data: { openNotetakerRecording: { url } } });
  const assign = vi.fn();
  const realLocation = window.location;
  beforeEach(() => {
    assign.mockReset();
    Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, assign } });
  });
  afterEach(() => Object.defineProperty(window, 'location', { configurable: true, value: realLocation }));

  it('is offered only while there is audio', () => {
    showMeeting();
    expect(screen.queryByTestId('notetaker-recording')).not.toBeInTheDocument();
  });

  it('plays the signed link it asked for', async () => {
    showMeeting({ has_recording: true });
    link('https://server.duncit.com/upload/notetaker-recording/m1?token=t');
    expect(document.querySelector('audio')).toBeNull();
    await userEvent.click(button('notetaker.recording.play'));
    expect(mutationOf(OPEN_NOTETAKER_RECORDING)).toHaveBeenCalledWith({ variables: { id: 'm1', download: false } });
    expect(await screen.findByLabelText(en('notetaker.recording.title'), { selector: 'audio' })).toHaveAttribute('src', 'https://server.duncit.com/upload/notetaker-recording/m1?token=t');
    expect(assign).not.toHaveBeenCalled();
  });

  it('downloads it, and says why when the link is refused', async () => {
    showMeeting({ has_recording: true });
    link('https://server.duncit.com/upload/notetaker-recording/m1?token=d&download=1');
    await userEvent.click(button('notetaker.recording.download'));
    expect(mutationOf(OPEN_NOTETAKER_RECORDING)).toHaveBeenCalledWith({ variables: { id: 'm1', download: true } });
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://server.duncit.com/upload/notetaker-recording/m1?token=d&download=1'));
    mutationOf(OPEN_NOTETAKER_RECORDING).mockRejectedValueOnce(new Error('There is no recording to play.'));
    await userEvent.click(button('notetaker.recording.download'));
    expect(await screen.findByText('There is no recording to play.')).toBeInTheDocument();
    expect(assign).toHaveBeenCalledTimes(1);
  });
});

describe('meeting actions', () => {
  it('reviews and saves a CRM meeting to the lead', async () => {
    showMeeting();
    await userEvent.click(button('notetaker.actions.reviewSave'));
    expect(mutationOf(REVIEW_NOTETAKER_NOTES)).toHaveBeenCalledWith({ variables: { id: 'm1', save_to_crm: true } });
    expect(await screen.findByText(en('notetaker.toast.savedToCrm'))).toBeInTheDocument();
  });

  it('marks a meeting outside the CRM reviewed', async () => {
    showMeeting({ source: 'EMPLOYEE', link: null });
    await userEvent.click(button('notetaker.actions.markReviewed'));
    expect(mutationOf(REVIEW_NOTETAKER_NOTES)).toHaveBeenCalledWith({ variables: { id: 'm1', save_to_crm: false } });
    expect(await screen.findByText(en('notetaker.toast.reviewed'))).toBeInTheDocument();
  });

  it('regenerates the notes', async () => {
    showMeeting();
    await userEvent.click(button('notetaker.actions.regenerate'));
    expect(mutationOf(REGENERATE_NOTETAKER_NOTES)).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(await screen.findByText(en('notetaker.toast.regenerating'))).toBeInTheDocument();
  });

  it('sends a scheduled meeting in now, or cancels it', async () => {
    showMeeting({ status: 'SCHEDULED', notes: null, notes_status: 'NONE', transcript_ready: false });
    noButton('notetaker.actions.exportMarkdown');
    await userEvent.click(button('notetaker.actions.joinNow'));
    expect(mutationOf(JOIN_NOTETAKER_NOW)).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(await screen.findByText(en('notetaker.toast.joining'))).toBeInTheDocument();
    await userEvent.click(button('notetaker.actions.cancel'));
    expect(mutationOf(CANCEL_NOTETAKER_MEETING)).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(await screen.findByText(en('notetaker.toast.cancelled'))).toBeInTheDocument();
  });

  it('stops a recording, and never offers Delete while in the call', async () => {
    showMeeting({ status: 'RECORDING' });
    noButton('notetaker.actions.delete');
    await userEvent.click(button('notetaker.actions.stop'));
    expect(mutationOf(STOP_NOTETAKER_MEETING)).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(await screen.findByText(en('notetaker.toast.stopped'))).toBeInTheDocument();
  });

  it('retries a failed meeting', async () => {
    showMeeting({ status: 'FAILED' });
    await userEvent.click(button('notetaker.actions.retry'));
    expect(mutationOf(RETRY_NOTETAKER_MEETING)).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(await screen.findByText(en('notetaker.toast.retried'))).toBeInTheDocument();
  });

  it('turns the buttons off while one is on its way', () => {
    busy.add(RETRY_NOTETAKER_MEETING);
    showMeeting({ status: 'FAILED' });
    expect(button('notetaker.actions.retry')).toBeDisabled();
    expect(button('notetaker.actions.delete')).toBeDisabled();
    expect(button('notetaker.actions.exportText')).toBeEnabled();
  });

  it('asks before deleting; No keeps it', async () => {
    showMeeting();
    await userEvent.click(button('notetaker.actions.delete'));
    const dialog = screen.getByRole('dialog', { name: en('notetaker.confirm.deleteTitle') });
    expect(dialog).toHaveTextContent(en('notetaker.confirm.deleteMessage'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mutationOf(DELETE_NOTETAKER_MEETING)).not.toHaveBeenCalled();
  });

  it('deletes after Yes and returns to the console', async () => {
    showMeeting();
    await userEvent.click(button('notetaker.actions.delete'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: en('notetaker.actions.delete') }));
    expect(mutationOf(DELETE_NOTETAKER_MEETING)).toHaveBeenCalledWith({ variables: { id: 'm1' } });
    expect(await screen.findByText(en('notetaker.toast.deleted'))).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/notetaker$/));
  });

  it('stays on the meeting when the delete failed', async () => {
    mutationOf(DELETE_NOTETAKER_MEETING).mockRejectedValueOnce(new Error('Still processing.'));
    showMeeting();
    await userEvent.click(button('notetaker.actions.delete'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: en('notetaker.actions.delete') }));
    expect(await screen.findByText('Still processing.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/notetaker/m1');
  });

  it('downloads the export as Markdown or text, read fresh from the server', async () => {
    client.query.mockResolvedValue({ data: { notetakerExport: '# Notes' } });
    showMeeting();
    await userEvent.click(button('notetaker.actions.exportMarkdown'));
    expect(client.query).toHaveBeenCalledWith({ query: NOTETAKER_EXPORT, variables: { id: 'm1', format: 'MARKDOWN' }, fetchPolicy: 'no-cache' });
    await waitFor(() => expect(download).toHaveBeenCalledWith('# Notes', 'notetaker-m1.md', 'text/markdown'));
    expect(await screen.findByText(en('notetaker.toast.exported', { vars: { file: 'notetaker-m1.md' } }))).toBeInTheDocument();
    await userEvent.click(button('notetaker.actions.exportText'));
    await waitFor(() => expect(download).toHaveBeenCalledWith('# Notes', 'notetaker-m1.txt', 'text/plain'));
  });

  it('downloads nothing when the export failed or came back empty-handed', async () => {
    client.query.mockRejectedValueOnce(new Error('Export failed.')).mockResolvedValueOnce({ data: {} });
    showMeeting();
    await userEvent.click(button('notetaker.actions.exportMarkdown'));
    expect(await screen.findByText('Export failed.')).toBeInTheDocument();
    await userEvent.click(button('notetaker.actions.exportText'));
    await waitFor(() => expect(client.query).toHaveBeenCalledTimes(2));
    expect(download).not.toHaveBeenCalled();
  });
});

describe('meeting tabs', () => {
  it('saves edited notes whole', async () => {
    const user = userEvent.setup();
    showMeeting();
    const summary = screen.getByRole('textbox', { name: en('notetaker.notes.summary') });
    await user.clear(summary);
    await user.type(summary, 'New summary');
    await user.click(button('notetaker.notes.save'));
    await waitFor(() => expect(mutationOf(UPDATE_NOTETAKER_NOTES)).toHaveBeenCalledTimes(1));
    const { variables } = mutationOf(UPDATE_NOTETAKER_NOTES).mock.calls[0][0];
    expect(variables.id).toBe('m1');
    expect(variables.notes).toMatchObject({ summary: 'New summary', decisions: ['Trial pod on Saturday'], action_items: [{ text: 'Share the quote', owner: 'Riya', due: 'Friday', done: false }] });
    expect(await screen.findByText(en('notetaker.toast.notesSaved'))).toBeInTheDocument();
  });

  it('opens the action items and saves a ticked one', async () => {
    const user = userEvent.setup();
    showMeeting({}, '/notetaker/m1?selectedtab=actionItems');
    const item = screen.getByTestId('notetaker-action-item-0');
    await user.click(within(item).getByRole('checkbox', { name: en('notetaker.actionItems.done') }));
    await user.click(button('notetaker.actionItems.save'));
    await waitFor(() => expect(mutationOf(UPDATE_NOTETAKER_NOTES)).toHaveBeenCalledTimes(1));
    expect(mutationOf(UPDATE_NOTETAKER_NOTES).mock.calls[0][0].variables.notes.action_items).toEqual([{ text: 'Share the quote', owner: 'Riya', due: 'Friday', done: true }]);
  });

  it('says the notes are being written, or not there yet', () => {
    const { unmount } = showMeeting({ notes: null, notes_status: 'GENERATING' });
    expect(screen.getByText(en('notetaker.notes.generating'))).toBeInTheDocument();
    unmount();
    showMeeting({ notes: null, notes_status: 'NONE' }, '/notetaker/m1?selectedtab=actionItems');
    expect(screen.getByText(en('notetaker.notes.none'))).toBeInTheDocument();
  });

  it('lists the transcript with times and speakers, searched on the server after a pause', async () => {
    const user = userEvent.setup();
    answer(NOTETAKER_TRANSCRIPT, ({ search }) => ({
      data: {
        notetakerTranscript: search
          ? []
          : [
              { start_ms: 0, speaker: 'Riya', text: 'Welcome everyone.' },
              { start_ms: 65_000, speaker: '', text: 'Let us look at the space.' },
            ],
      },
    }));
    showMeeting({}, '/notetaker/m1?selectedtab=transcript');
    expect(asked.get(NOTETAKER_TRANSCRIPT)).toMatchObject({ variables: { id: 'm1', search: null }, skip: false });
    const list = screen.getByRole('list', { name: en('notetaker.tab.transcript') });
    expect(within(list).getByText('Welcome everyone.')).toBeInTheDocument();
    expect(within(list).getByText('0:00 · Riya')).toBeInTheDocument();
    expect(within(list).getByText('1:05')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: en('notetaker.transcript.search') }), '  quote ');
    await waitFor(() => expect(asked.get(NOTETAKER_TRANSCRIPT)?.variables).toEqual({ id: 'm1', search: 'quote' }));
    expect(screen.getByText(en('notetaker.transcript.empty'))).toHaveAttribute('role', 'status');
  });

  it('says the transcript is not ready and does not ask for it', () => {
    showMeeting({ transcript_ready: false }, '/notetaker/m1?selectedtab=transcript');
    expect(screen.getByText(en('notetaker.transcript.notReady'))).toBeInTheDocument();
    expect(asked.get(NOTETAKER_TRANSCRIPT)?.skip).toBe(true);
  });

  it('shows the transcript is loading', () => {
    answer(NOTETAKER_TRANSCRIPT, { loading: true });
    showMeeting({}, '/notetaker/m1?selectedtab=transcript');
    expect(screen.getByTestId('loader')).toBeInTheDocument();
  });

  it('shows the transcript’s error', () => {
    answer(NOTETAKER_TRANSCRIPT, { error: new Error('Transcript gone.') });
    showMeeting({}, '/notetaker/m1?selectedtab=transcript');
    expect(screen.getByText(/Transcript gone\./)).toBeInTheDocument();
  });

  it('lists the activity in words, with an event it does not know as named', async () => {
    showMeeting({ events: [...detail().events, { at: '2026-12-22T09:50:00.000Z', action: 'ARCHIVED', by: '', note: '' }] }, '/notetaker/m1?selectedtab=activity');
    const list = screen.getByTestId('notetaker-activity');
    expect(within(list).getByText(en('notetaker.activity.action.JOIN'))).toBeInTheDocument();
    expect(within(list).getByText('TRANSCODED — six parts')).toBeInTheDocument();
    expect(within(list).getByText('ARCHIVED')).toBeInTheDocument();
    expect(within(list).getByText(`${formatDateTime('2026-12-22T09:01:00.000Z')} · system`)).toBeInTheDocument();
    expect(within(list).getByText(formatDateTime('2026-12-22T09:50:00.000Z'))).toBeInTheDocument();
  });

  it('words what happened to the messages sent to others', () => {
    const events = ['DELIVERED', 'DELIVERY_FAILED', 'DELIVERY_RETRIED', 'DELIVERY_CANCELLED'].map((action) => ({ at: '2026-12-22T10:00:00.000Z', action, by: '', note: '' }));
    showMeeting({ events }, '/notetaker/m1?selectedtab=activity');
    const list = screen.getByTestId('notetaker-activity');
    for (const action of ['DELIVERED', 'DELIVERY_FAILED', 'DELIVERY_RETRIED', 'DELIVERY_CANCELLED']) {
      expect(within(list).getByText(en(`notetaker.activity.action.${action}`))).toBeInTheDocument();
    }
    expect(within(list).queryByText('DELIVERY_FAILED')).not.toBeInTheDocument();
  });

  it('says there is no activity yet', () => {
    showMeeting({ events: [] }, '/notetaker/m1?selectedtab=activity');
    expect(screen.getByText(en('notetaker.activity.empty'))).toBeInTheDocument();
  });

  it('switches tabs by the address', async () => {
    showMeeting();
    await userEvent.click(screen.getByRole('tab', { name: en('notetaker.tab.activity') }));
    expect(screen.getByTestId('location')).toHaveTextContent('selectedtab=activity');
  });
});
