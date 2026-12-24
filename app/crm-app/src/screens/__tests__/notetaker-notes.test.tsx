import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import * as docs from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { activityLabel } from '../notetaker/meeting/ActivityTab';
import { statusLabel } from '../notetaker/MeetingStatusChip';
import { NotetakerMeetingScreen } from '../notetaker/NotetakerMeetingScreen';
import { fallbackT } from '@/i18n/fallback';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { id: 'm1' } }),
}));

/** A meeting's Summary, Action items, Transcript and Activity tabs. */

const request = gqlRequest as jest.Mock;
const EMPTY_LISTS = {
  blockers: [],
  requirements: [],
  objections: [],
  commitments: [],
  follow_ups: [],
  completed_work: [],
  outputs: [],
};
const NOTES = {
  summary: 'Agreed on a weekend trial pod.',
  decisions: ['Trial on Saturday'],
  ...EMPTY_LISTS,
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
  scheduled_at: null,
  started_at: null,
  admitted_at: null,
  ended_at: null,
  duration_seconds: null,
  participants: null,
  language: 'en',
  owner_name: 'Priya',
  consent_confirmed_by: 'Priya',
  consent_confirmed_at: null,
  notes_status: 'READY',
  notes_error: '',
  reviewed_by: '',
  reviewed_at: null,
  crm_activity_id: '',
  segments_total: 0,
  segments_done: 0,
  transcript_ready: true,
  created_at: '2026-12-23T10:00:00.000Z',
  link: null,
  notes: NOTES,
  events: [
    { at: '2026-12-23T10:00:00.000Z', action: 'SCHEDULED', by: 'Priya', note: '' },
    { at: '2026-12-23T10:05:00.000Z', action: 'ADMITTED', by: '', note: 'Host let it in' },
  ],
};
const LINES = [
  { start_ms: 0, end_ms: 4000, speaker: 'Asha', text: 'Welcome to Brew Cafe.' },
  { start_ms: 65_000, end_ms: 70_000, speaker: '', text: 'Saturday works for the trial.' },
];
type Handler = (vars: Record<string, unknown>) => unknown;
let meeting: Record<string, unknown>;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const handler = overrides.get(doc);
    if (handler) return handler(vars);
    if (doc === docs.CrmAppNotetakerMeetingDocument) return { notetakerMeeting: meeting };
    if (doc === docs.CrmAppNotetakerTranscriptDocument) {
      const search = typeof vars.search === 'string' ? vars.search.toLowerCase() : '';
      return {
        notetakerTranscript: LINES.filter((line) => line.text.toLowerCase().includes(search)),
      };
    }
    if (doc === docs.CrmAppNotetakerUpdateNotesDocument)
      return { updateNotetakerNotes: { id: 'm1' } };
    if (doc === docs.CrmAppNotetakerRegenerateDocument)
      return { regenerateNotetakerNotes: { id: 'm1' } };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const openTab = async (key: string) => {
  const tab = await screen.findByTestId(`meeting-tab-${key}`);
  fireEvent.press(tab);
};

beforeEach(() => {
  jest.clearAllMocks();
  meeting = { ...MEETING };
  serve();
});

describe('Summary tab', () => {
  it('edits the summary and the lists, adding and removing rows, and saves the whole notes', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    const summary = await screen.findByTestId('notes-summary');
    expect(summary.props.value).toBe('Agreed on a weekend trial pod.');
    expect(screen.getByTestId('notes-decisions-0').props.value).toBe('Trial on Saturday');
    fireEvent.changeText(summary, ' Trial pod on Saturday. ');
    fireEvent.press(screen.getByTestId('notes-blockers-add'));
    fireEvent.changeText(screen.getByTestId('notes-blockers-0'), 'Parking is tight');
    fireEvent.press(screen.getByTestId('notes-follow_ups-add'));
    fireEvent.press(screen.getByTestId('notes-decisions-remove-0'));
    await act(async () => fireEvent.press(screen.getByTestId('notes-save')));
    expect(callsTo(docs.CrmAppNotetakerUpdateNotesDocument)[0]?.[1]).toEqual({
      id: 'm1',
      notes: {
        ...NOTES,
        summary: 'Trial pod on Saturday.',
        decisions: [],
        blockers: ['Parking is tight'],
        follow_ups: [],
      },
    });
    expect(screen.getByTestId('notes-save-done')).toHaveTextContent('Notes saved.');
  });

  it('labels each row by its list and number for screen readers', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    const list = within(await screen.findByTestId('notes-list-decisions'));
    expect(list.getByLabelText('Decisions 1')).toBeOnTheScreen();
    expect(list.getByLabelText('Remove Decisions 1')).toBeOnTheScreen();
    expect(list.getByText('Add to Decisions')).toBeOnTheScreen();
  });

  it('refuses a row longer than the server takes, and says why a save failed', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    fireEvent.changeText(await screen.findByTestId('notes-decisions-0'), 'x'.repeat(1001));
    await act(async () => fireEvent.press(screen.getByTestId('notes-save')));
    expect(screen.getByText('Keep it under 1000 characters.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerUpdateNotesDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('notes-decisions-0'), 'Trial on Sunday');
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppNotetakerUpdateNotesDocument,
          () => Promise.reject(new Error('Reviewed already')),
        ],
      ]),
    );
    await act(async () => fireEvent.press(screen.getByTestId('notes-save')));
    expect(screen.getByTestId('notes-save-error')).toHaveTextContent('Reviewed already');
  });

  it('says the notes are being written, or that there are none yet, instead of empty boxes', async () => {
    meeting = { ...MEETING, notes_status: 'GENERATING' };
    const { unmount } = renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByTestId('meeting-notes-notice')).toHaveTextContent(
      'The notes are being written.',
    );
    unmount();
    meeting = { ...MEETING, notes_status: 'NONE', notes: null };
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('actionItems');
    expect(screen.getByTestId('meeting-notes-notice')).toHaveTextContent(
      'No notes yet. They are written once the meeting is transcribed.',
    );
    expect(screen.queryByTestId('notetaker-action-items-form')).toBeNull();
  });

  it('takes the server’s new notes while nothing was typed', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    await screen.findByTestId('notes-summary');
    meeting = { ...MEETING, notes: { ...NOTES, summary: 'Written again.' } };
    await act(async () => fireEvent.press(screen.getByTestId('meeting-regenerate')));
    await waitFor(() =>
      expect(screen.getByTestId('notes-summary').props.value).toBe('Written again.'),
    );
  });

  it('keeps what was typed when the server sends new notes', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    fireEvent.changeText(await screen.findByTestId('notes-summary'), 'My own words');
    meeting = { ...MEETING, notes: { ...NOTES, summary: 'Written again.' } };
    await act(async () => fireEvent.press(screen.getByTestId('meeting-regenerate')));
    expect(callsTo(docs.CrmAppNotetakerMeetingDocument).length).toBeGreaterThan(1);
    expect(screen.getByTestId('notes-summary').props.value).toBe('My own words');
  });
});

describe('Meeting facts', () => {
  it('says when the bot was let in, and who reviewed the notes and saved them to the lead', async () => {
    meeting = {
      ...MEETING,
      admitted_at: '2026-12-23T10:05:00.000Z',
      reviewed_by: 'Priya',
      reviewed_at: null,
      crm_activity_id: 'a1',
    };
    renderWithTheme(<NotetakerMeetingScreen />);
    expect(await screen.findByText(/^Admitted /)).toBeOnTheScreen();
    expect(screen.queryByText('Not admitted')).toBeNull();
    expect(screen.getByTestId('meeting-reviewed')).toHaveTextContent(
      'Reviewed by Priya, — Saved to the lead’s activity.',
    );
  });
});

describe('Action items tab', () => {
  it('edits, ticks, adds and removes action items, refusing one without words', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('actionItems');
    expect(screen.getByTestId('action-item-text-0').props.value).toBe('Send the menu');
    fireEvent.press(screen.getByTestId('action-item-done-0'));
    fireEvent.changeText(screen.getByTestId('action-item-owner-0'), 'Rahul');
    fireEvent.press(screen.getByTestId('action-item-add'));
    await act(async () => fireEvent.press(screen.getByTestId('action-items-save')));
    expect(screen.getByText('This is required.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerUpdateNotesDocument)).toHaveLength(0);
    fireEvent.changeText(screen.getByTestId('action-item-text-1'), 'Book the slot');
    fireEvent.changeText(screen.getByTestId('action-item-due-1'), ' Monday ');
    await act(async () => fireEvent.press(screen.getByTestId('action-items-save')));
    expect(callsTo(docs.CrmAppNotetakerUpdateNotesDocument)[0]?.[1].notes.action_items).toEqual([
      { text: 'Send the menu', owner: 'Rahul', due: 'Friday', done: true },
      { text: 'Book the slot', owner: '', due: 'Monday', done: false },
    ]);
    fireEvent.press(screen.getByTestId('action-item-remove-1'));
    fireEvent.press(screen.getByTestId('action-item-remove-0'));
    expect(screen.getByText('No action items.')).toBeOnTheScreen();
  });
});

describe('Transcript tab', () => {
  it('lists the lines with their time and speaker, and searches them on the server', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('transcript');
    expect(await screen.findByText('Welcome to Brew Cafe.')).toBeOnTheScreen();
    expect(screen.getByText('0:00')).toBeOnTheScreen();
    expect(screen.getByText('1:05')).toBeOnTheScreen();
    expect(screen.getByText('Asha')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerTranscriptDocument)[0]?.[1]).toEqual({
      id: 'm1',
      search: null,
    });
    fireEvent.changeText(screen.getByTestId('transcript-search'), ' saturday ');
    await waitFor(() =>
      expect(callsTo(docs.CrmAppNotetakerTranscriptDocument).at(-1)?.[1]).toEqual({
        id: 'm1',
        search: 'saturday',
      }),
    );
    await waitFor(() => expect(screen.queryByText('Welcome to Brew Cafe.')).toBeNull());
    fireEvent.changeText(screen.getByTestId('transcript-search'), 'pizza');
    expect(await screen.findByText('No line contains that.')).toBeOnTheScreen();
  });

  it('says when the transcript is not ready, and when it could not be read', async () => {
    meeting = { ...MEETING, transcript_ready: false };
    const { unmount } = renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('transcript');
    expect(screen.getByText('The transcript is not ready yet.')).toBeOnTheScreen();
    unmount();
    meeting = { ...MEETING };
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppNotetakerTranscriptDocument, () => Promise.reject(new Error('Audio deleted'))],
      ]),
    );
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('transcript');
    expect(await screen.findByText('Audio deleted')).toBeOnTheScreen();
    serve();
    await act(async () => fireEvent.press(screen.getByTestId('state-retry')));
    expect(await screen.findByText('Welcome to Brew Cafe.')).toBeOnTheScreen();
  });
});

describe('Status and event words', () => {
  const STATUSES = [
    'SCHEDULED',
    'QUEUED',
    'JOINING',
    'WAITING_ADMISSION',
    'RECORDING',
    'PROCESSING',
    'COMPLETED',
    'FAILED',
    'CANCELLED',
  ] as const;
  const EVENTS = [
    'SCHEDULED',
    'CONSENT',
    'JOIN',
    'ADMITTED',
    'LEFT',
    'STOPPED',
    'FAILED',
    'RETRIED',
    'NOTES_EDITED',
    'REVIEWED',
    'SAVED_TO_CRM',
    'CANCELLED',
    'DELIVERED',
    'DELIVERY_FAILED',
    'DELIVERY_RETRIED',
    'DELIVERY_CANCELLED',
  ];

  it('names every status in the portal’s words, each its own', () => {
    const words = STATUSES.map((status) => statusLabel(status, fallbackT));
    STATUSES.forEach((status, i) => {
      expect(words[i]).toBe(fallbackT(`notetaker.status.${status}`));
      expect(words[i]).not.toContain('notetaker.');
    });
    expect(new Set(words).size).toBe(STATUSES.length);
  });

  it('names every event in the portal’s words, each its own', () => {
    const words = EVENTS.map((event) => activityLabel(event, fallbackT));
    EVENTS.forEach((event, i) => {
      expect(words[i]).toBe(fallbackT(`notetaker.activity.action.${event}`));
      expect(words[i]).not.toContain('notetaker.');
    });
    expect(new Set(words).size).toBe(EVENTS.length);
  });
});

describe('Deliveries tab', () => {
  it('opens from the meeting’s tabs and reads that meeting’s deliveries', async () => {
    const original = request.getMockImplementation();
    request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) =>
      doc === docs.CrmAppNotetakerDeliveriesDocument
        ? { notetakerDeliveries: [] }
        : original?.(doc, vars),
    );
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('deliveries');
    expect(await screen.findByText(fallbackT('notetaker.delivery.panelEmpty'))).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppNotetakerDeliveriesDocument)[0]?.[1]).toEqual({ meeting_id: 'm1' });
  });
});

describe('Activity tab', () => {
  it('lists what happened, by whom and when, with any note', async () => {
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('activity');
    expect(screen.getByText('Scheduled')).toBeOnTheScreen();
    expect(screen.getByText('Admitted')).toBeOnTheScreen();
    expect(screen.getByText('Host let it in')).toBeOnTheScreen();
    expect(screen.getByText(/ · Priya$/)).toBeOnTheScreen();
  });

  it('says when nothing happened yet, and names an event it has no words for by the server’s name', async () => {
    meeting = { ...MEETING, events: [] };
    renderWithTheme(<NotetakerMeetingScreen />);
    await openTab('activity');
    expect(screen.getByText('No activity yet.')).toBeOnTheScreen();
    expect(activityLabel('REVIEWED', fallbackT)).toBe('Reviewed');
    expect(activityLabel('PAUSED_FOR_CPU', fallbackT)).toBe('PAUSED_FOR_CPU');
  });
});
