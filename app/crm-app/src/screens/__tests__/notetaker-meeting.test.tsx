import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { exportFileName } from '@/features/notetaker/useMeetingActions';
import * as docs from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { NotetakerMeetingScreen } from '../notetaker/NotetakerMeetingScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { id: 'm1' } }),
}));

/** One meeting: its facts and the actions its state allows. */

const request = gqlRequest as jest.Mock;
const NOTES = {
  summary: 'Agreed on a weekend trial pod.',
  decisions: ['Trial on Saturday'],
  blockers: [],
  requirements: [],
  objections: [],
  commitments: [],
  follow_ups: [],
  completed_work: [],
  outputs: [],
  action_items: [{ text: 'Send the menu', owner: 'Asha', due: 'Friday', done: false }],
};
const MEETING = {
  id: 'm1',
  title: 'Brew Cafe intro',
  meeting_url: 'https://meet.google.com/abc-defg-hij',
  bot_name: 'Duncit CRM Note Taker',
  status: 'COMPLETED',
  failure_reason: '',
  auto_join: true,
  scheduled_at: '2026-12-24T10:00:00.000Z',
  started_at: '2026-12-24T10:01:00.000Z',
  admitted_at: '2026-12-24T10:02:00.000Z',
  ended_at: '2026-12-24T10:47:00.000Z',
  duration_seconds: 2700,
  participants: 3,
  language: 'mixed',
  owner_name: 'Priya',
  consent_confirmed_by: 'Priya',
  consent_confirmed_at: '2026-12-23T10:00:00.000Z',
  notes_status: 'READY',
  notes_error: '',
  reviewed_by: '',
  reviewed_at: null,
  crm_activity_id: '',
  segments_total: 9,
  segments_done: 9,
  transcript_ready: true,
  created_at: '2026-12-23T10:00:00.000Z',
  link: { kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: 'v1', label: 'Brew Cafe' },
  notes: NOTES,
  events: [],
};
type Handler = (vars: Record<string, unknown>) => unknown;
let meeting: Record<string, unknown>;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppNotetakerMeetingDocument) return { notetakerMeeting: meeting };
    if (doc === docs.CrmAppNotetakerExportDocument) return { notetakerExport: '# Brew Cafe intro' };
    if (doc === docs.CrmAppNotetakerDeleteDocument) return { deleteNotetakerMeeting: true };
    if (doc === docs.CrmAppNotetakerReviewDocument) {
      meeting = {
        ...meeting,
        reviewed_by: 'Priya',
        reviewed_at: '2026-12-24T11:00:00.000Z',
        crm_activity_id: vars.save_to_crm ? 'a1' : '',
      };
      return { reviewNotetakerNotes: { id: 'm1' } };
    }
    return { ok: { id: 'm1' } };
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));

beforeEach(() => {
  jest.clearAllMocks();
  meeting = { ...MEETING };
  serve();
});

describe('NotetakerMeetingScreen', () => {
  it('shows the meeting’s facts and titles the page with it', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByTestId('meeting-facts')).toBeOnTheScreen();
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Brew Cafe intro' });
    expect(screen.getByTestId('meeting-status')).toHaveTextContent('Completed');
    expect(screen.getByText('Duncit CRM Note Taker')).toBeOnTheScreen();
    expect(screen.getByText(/^Admitted /)).toBeOnTheScreen();
    expect(screen.getByText('45m')).toBeOnTheScreen();
    expect(screen.getByText('3')).toBeOnTheScreen();
    expect(screen.getByText('Auto detect (mixed)')).toBeOnTheScreen();
    // No stored audio: nothing to play.
    expect(screen.queryByTestId('meeting-recording')).toBeNull();
    expect(screen.getByText(/^Confirmed by Priya, /)).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('meeting-lead-link'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v1' });
  });

  it('offers the recording while its audio is stored', async () => {
    meeting = { ...MEETING, has_recording: true };
    serve();
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByTestId('meeting-recording-play')).toBeOnTheScreen();
    expect(screen.getByTestId('meeting-recording-download')).toBeOnTheScreen();
  });

  it('says what is missing on a meeting not yet joined, and why one failed', async () => {
    meeting = {
      ...MEETING,
      status: 'FAILED',
      admitted_at: null,
      started_at: null,
      ended_at: null,
      duration_seconds: null,
      participants: null,
      owner_name: '',
      language: 'auto-ish',
      consent_confirmed_by: '',
      failure_reason: 'Nobody admitted the note taker.',
      notes_error: 'The AI notes failed.',
      notes_status: 'FAILED',
      notes: null,
      transcript_ready: false,
      link: {
        kind: 'ONBOARDING_MEETING',
        entity_type: '',
        entity_id: 'o1',
        label: 'Onboarding call',
      },
    };
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByText('Not admitted')).toBeOnTheScreen();
    expect(screen.getByText('Not confirmed')).toBeOnTheScreen();
    expect(screen.getByText('Nobody admitted the note taker.')).toBeOnTheScreen();
    expect(screen.getByText('The AI notes failed.')).toBeOnTheScreen();
    expect(screen.getByText('Onboarding call')).toBeOnTheScreen();
    expect(screen.queryByTestId('meeting-lead-link')).toBeNull();
    expect(screen.queryByText('Recorded')).toBeNull();
    expect(screen.getByTestId('meeting-retry')).toBeOnTheScreen();
    expect(screen.queryByTestId('meeting-export')).toBeNull();
  });

  it('shows the transcription progress and reads the meeting again every five seconds while it is busy', async () => {
    meeting = {
      ...MEETING,
      status: 'PROCESSING',
      segments_done: 4,
      notes_status: 'NONE',
      notes: null,
    };
    jest.useFakeTimers();
    try {
      renderWithTheme(<NotetakerMeetingScreen />);
      const progress = await screen.findByTestId('meeting-progress');
      expect(progress).toHaveTextContent('Transcribed 4 of 9 parts');
      expect(screen.queryByTestId('meeting-delete')).toBeNull();
      const before = callsTo(docs.CrmAppNotetakerMeetingDocument).length;
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(callsTo(docs.CrmAppNotetakerMeetingDocument)).toHaveLength(before + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows a meeting that could not be read, with a retry', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerMeetingDocument, () => Promise.reject(new Error('Not yours'))],
      ]),
    );
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByText('Not yours')).toBeOnTheScreen();
    serve();
    await press('state-retry');
    expect(await screen.findByTestId('meeting-facts')).toBeOnTheScreen();
  });
});

describe('MeetingActionsBar', () => {
  it('sends the bot now and cancels a scheduled meeting, saying so and reading it again', async () => {
    meeting = {
      ...MEETING,
      status: 'SCHEDULED',
      notes_status: 'NONE',
      notes: null,
      transcript_ready: false,
    };
    renderWithTheme(<NotetakerMeetingScreen />);
    await screen.findByTestId('meeting-joinNow');
    await press('meeting-joinNow');
    expect(callsTo(docs.CrmAppNotetakerJoinNowDocument)[0]?.[1]).toEqual({ id: 'm1' });
    expect(screen.getByTestId('meeting-action-done')).toHaveTextContent(
      'The note taker is on its way into the meeting.',
    );
    await press('meeting-cancel');
    expect(callsTo(docs.CrmAppNotetakerCancelDocument)).toHaveLength(1);
    expect(screen.getByTestId('meeting-action-done')).toHaveTextContent('Meeting cancelled.');
    await waitFor(() =>
      expect(callsTo(docs.CrmAppNotetakerMeetingDocument).length).toBeGreaterThan(2),
    );
  });

  it('stops a recording meeting', async () => {
    meeting = {
      ...MEETING,
      status: 'RECORDING',
      notes_status: 'NONE',
      notes: null,
      transcript_ready: false,
    };
    renderWithTheme(<NotetakerMeetingScreen />);
    await screen.findByTestId('meeting-stop');
    await press('meeting-stop');
    expect(callsTo(docs.CrmAppNotetakerStopDocument)).toHaveLength(1);
    expect(screen.getByTestId('meeting-action-done')).toHaveTextContent(
      'The note taker left the meeting. What it recorded is being transcribed.',
    );
  });

  it('retries and regenerates, and says why one was refused', async () => {
    meeting = { ...MEETING, notes_status: 'FAILED' };
    renderWithTheme(<NotetakerMeetingScreen />);
    await screen.findByTestId('meeting-retry');
    await press('meeting-retry');
    expect(screen.getByTestId('meeting-action-done')).toHaveTextContent('Trying again.');
    await press('meeting-regenerate');
    expect(callsTo(docs.CrmAppNotetakerRegenerateDocument)).toHaveLength(1);
    expect(screen.getByTestId('meeting-action-done')).toHaveTextContent('Writing the notes again.');
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerRetryDocument, () => Promise.reject(new Error('Worker offline'))],
      ]),
    );
    await press('meeting-retry');
    expect(screen.getByTestId('meeting-action-error')).toHaveTextContent('Worker offline');
  });

  it('exports the Markdown to the share sheet, and says when the phone cannot share', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    await screen.findByTestId('meeting-export');
    await press('meeting-export');
    expect(callsTo(docs.CrmAppNotetakerExportDocument)[0]?.[1]).toEqual({
      id: 'm1',
      format: 'MARKDOWN',
    });
    expect(FileSystem.writeAsStringAsync).toHaveBeenCalledWith(
      `file:///cache/${exportFileName('m1')}`,
      '# Brew Cafe intro',
      { encoding: 'utf8' },
    );
    expect(Sharing.shareAsync).toHaveBeenCalled();
    expect(screen.queryByTestId('meeting-action-done')).toBeNull();
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    await press('meeting-export');
    expect(screen.getByTestId('meeting-action-error')).toHaveTextContent(
      'This phone cannot share files.',
    );
  });

  it('reviews a lead’s notes into its activity, then shows who reviewed them', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByTestId('meeting-review')).toHaveTextContent('Review & save to CRM');
    await press('meeting-review');
    expect(callsTo(docs.CrmAppNotetakerReviewDocument)[0]?.[1]).toEqual({
      id: 'm1',
      save_to_crm: true,
    });
    expect(await screen.findByTestId('meeting-reviewed')).toHaveTextContent(
      /^Reviewed by Priya, .+ Saved to the lead’s activity\.$/,
    );
    expect(screen.getByTestId('meeting-action-done')).toHaveTextContent(
      'Notes saved to the lead’s activity.',
    );
    expect(screen.queryByTestId('meeting-review')).toBeNull();
  });

  it('marks notes reviewed when the meeting is about no lead', async () => {
    meeting = { ...MEETING, link: null };
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByTestId('meeting-review')).toHaveTextContent('Mark reviewed');
    await press('meeting-review');
    expect(callsTo(docs.CrmAppNotetakerReviewDocument)[0]?.[1]).toEqual({
      id: 'm1',
      save_to_crm: false,
    });
    await waitFor(() =>
      expect(screen.getByTestId('meeting-action-done')).toHaveTextContent('Notes marked reviewed.'),
    );
  });

  it('deletes only after the confirm, keeping the dialog open with the reason when it fails', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    await screen.findByTestId('meeting-delete');
    fireEvent.press(screen.getByTestId('meeting-delete'));
    expect(screen.getByText('Delete this meeting?')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('meeting-delete-confirm-cancel'));
    expect(callsTo(docs.CrmAppNotetakerDeleteDocument)).toHaveLength(0);
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerDeleteDocument, () => Promise.reject(new Error('Still recording'))],
      ]),
    );
    fireEvent.press(screen.getByTestId('meeting-delete'));
    await press('meeting-delete-confirm-confirm');
    expect(screen.getByTestId('meeting-delete-confirm-error')).toHaveTextContent('Still recording');
    expect(screen.queryByTestId('meeting-action-error')).toBeNull();
    serve();
    await press('meeting-delete-confirm-confirm');
    expect(callsTo(docs.CrmAppNotetakerDeleteDocument)).toHaveLength(2);
    expect(mockNav.goBack).toHaveBeenCalled();
  });
});
