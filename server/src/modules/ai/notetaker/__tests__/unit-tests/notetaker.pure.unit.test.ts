/**
 * The Notetaker's pure parts: when new joins must wait, how a meeting and its
 * notes are shown and exported (escaped, nothing invented), how a transcript
 * reads and is searched, the speech source ids, the notes reply parser and the
 * calendar link rules.
 */
import { Types } from 'mongoose';
import { pauseReason } from '../../notetaker.pressure';
import { exportMeeting, notesDocument, notesHtml, toView } from '../../notetaker.view';
import { asText, searchLines, stamp, type MeetingLine } from '../../notetaker.transcript';
import { parseSourceId, segmentFileName, segmentSourceId } from '../../notetaker.speech';
import { parseNotes } from '../../notetaker.notes';
import { calendarSource, meetLinkOf } from '../../notetaker.calendar';
import type { LeanNotetakerMeeting, NotetakerNotes } from '../../notetaker.model';
import { assertInputObjectType, buildSchema } from 'graphql';
import { notetakerTypeDefs } from '../../graphql/notetaker.schema';

const LIMITS = { pause_cpu_percent: 85, pause_memory_percent: 90, min_free_disk_gb: 20, max_concurrent: 1 };
const calmHost = { cpu_percent: 10, memory_percent: 40, disk_free_gb: 200 };
const idleWorker = { active: 0, max: 2, cpu_percent: 5, memory_percent: 20, disk_free_gb: 50 };

describe('notetaker schema', () => {
  it('is valid SDL with every console operation and the consent field required', () => {
    const schema = buildSchema(`scalar Upload
input TableQueryInput { page: Int }
type Query { _: Boolean }
type Mutation { _: Boolean }
${notetakerTypeDefs}`);
    expect(Object.keys(schema.getQueryType()?.getFields() ?? {})).toEqual(expect.arrayContaining(['notetakerMeetingsTable', 'notetakerTranscript', 'notetakerHealth']));
    expect(Object.keys(schema.getMutationType()?.getFields() ?? {})).toEqual(expect.arrayContaining(['scheduleNotetakerMeeting', 'reviewNotetakerNotes', 'connectNotetakerCalendar']));
    expect(String(assertInputObjectType(schema.getType('NotetakerScheduleInput')).getFields().consent_confirmed.type)).toBe('Boolean!');
  });
});

describe('pauseReason', () => {
  it('lets a join go when host and worker have room', () => {
    expect(pauseReason(calmHost, idleWorker, LIMITS)).toBe('');
  });

  it('waits on a busy CPU, full memory or a nearly full disk, naming the number', () => {
    expect(pauseReason({ ...calmHost, cpu_percent: 85 }, idleWorker, LIMITS)).toBe('The server CPU is at 85% (limit 85%).');
    expect(pauseReason({ ...calmHost, memory_percent: 95 }, idleWorker, LIMITS)).toBe('The server memory is at 95% (limit 90%).');
    expect(pauseReason({ ...calmHost, disk_free_gb: 19.9 }, idleWorker, LIMITS)).toBe('Only 19.9 GB of disk is free (at least 20 GB needed).');
  });

  it('waits when the worker is missing, full (the lower of its own and the Tech limit) or short of memory', () => {
    expect(pauseReason(calmHost, null, LIMITS)).toBe('The meeting worker is not reachable.');
    expect(pauseReason(calmHost, { ...idleWorker, active: 1 }, LIMITS)).toBe('The worker is busy with 1 meeting(s).');
    expect(pauseReason(calmHost, { ...idleWorker, active: 1, max: 1 }, { ...LIMITS, max_concurrent: 4 })).toBe('The worker is busy with 1 meeting(s).');
    expect(pauseReason(calmHost, { ...idleWorker, memory_percent: 91 }, LIMITS)).toBe('The worker memory is at 91%.');
    expect(pauseReason(calmHost, { ...idleWorker, memory_percent: null }, LIMITS)).toBe('');
  });
});

const NOTES: NotetakerNotes = {
  summary: 'Agreed the <b>launch</b> date.',
  decisions: ['Launch on Monday'],
  action_items: [
    { text: 'Send the deck', owner: 'Asha', due: 'Friday', done: true },
    { text: 'Book the venue', owner: '', due: '', done: false },
  ],
  blockers: [],
  requirements: [],
  objections: ['Price is high'],
  commitments: [],
  follow_ups: [],
  completed_work: [],
  outputs: [],
};

function meeting(over: Partial<LeanNotetakerMeeting> = {}): LeanNotetakerMeeting {
  const at = new Date('2026-12-01T10:00:00.000Z');
  return {
    _id: new Types.ObjectId('64b000000000000000000001'),
    source: 'CRM',
    title: 'Call with Cafe & Co',
    meeting_url: 'https://meet.google.com/abc-defg-hij',
    bot_name: 'Duncit CRM Note Taker',
    status: 'COMPLETED',
    failure_code: '',
    failure_reason: '',
    auto_join: true,
    scheduled_at: at,
    session_id: '',
    join_attempts: 1,
    stop_requested: false,
    started_at: at,
    admitted_at: null,
    ended_at: null,
    duration_seconds: 60,
    participants: 2,
    language: 'mixed',
    link: null,
    owner_id: new Types.ObjectId('64b0000000000000000000aa'),
    owner_name: 'Ravi',
    consent_confirmed_by: 'Ravi',
    consent_confirmed_at: at,
    segments: [
      { index: 0, start_ms: 0, seconds: 300, file_id: '', status: 'DONE', transcript_id: 'x', error: '', audio_deleted_at: null },
      { index: 1, start_ms: 300_000, seconds: 40, file_id: 'vps-private:a.wav', status: 'TRANSCRIBING', transcript_id: '', error: '', audio_deleted_at: null },
    ],
    notes: NOTES,
    notes_status: 'READY',
    notes_error: '',
    reviewed_by: '',
    reviewed_at: null,
    crm_activity_id: '',
    calendar_event_id: '',
    events: [{ at, action: 'SCHEDULED', by: 'Ravi', note: '' }],
    created_at: at,
    updated_at: at,
    ...over,
  };
}

const LINES: MeetingLine[] = [
  { start_ms: 0, end_ms: 4000, speaker: 'Asha', text: 'Hello team' },
  { start_ms: 65_000, end_ms: 70_000, speaker: '', text: 'The price is fine' },
];

describe('toView', () => {
  it('turns ids and dates into strings and counts the transcribed pieces', () => {
    const view = toView(meeting());
    expect(view.id).toBe('64b000000000000000000001');
    expect(view.owner_id).toBe('64b0000000000000000000aa');
    expect(view.scheduled_at).toBe('2026-12-01T10:00:00.000Z');
    expect(view.admitted_at).toBeNull();
    expect(view.reviewed_at).toBeNull();
    expect(view.segments_total).toBe(2);
    expect(view.segments_done).toBe(1);
    expect(view.transcript_ready).toBe(true);
    expect(view.events[0].at).toBe('2026-12-01T10:00:00.000Z');
  });

  it('has no transcript until a piece is done', () => {
    const view = toView(meeting({ segments: [] }));
    expect(view.transcript_ready).toBe(false);
    expect(view.segments_done).toBe(0);
  });
});

describe('notesDocument and notesHtml', () => {
  it('writes Markdown with checked action items and only the sections somebody spoke to', () => {
    const doc = notesDocument(NOTES, true);
    expect(doc).toContain('## Summary\nAgreed the <b>launch</b> date.');
    expect(doc).toContain('- [x] Send the deck · owner: Asha · due: Friday');
    expect(doc).toContain('- [ ] Book the venue');
    expect(doc).toContain('## Decisions\n- Launch on Monday');
    expect(doc).toContain('## Objections\n- Price is high');
    expect(doc).not.toContain('Blockers');
  });

  it('writes plain text with capital headings, and a dash for an empty summary', () => {
    const doc = notesDocument({ ...NOTES, summary: '', action_items: [] }, false);
    expect(doc.startsWith('SUMMARY\n-')).toBe(true);
    expect(doc).toContain('DECISIONS\n* Launch on Monday');
    expect(doc).not.toContain('ACTION ITEMS');
  });

  it('escapes every word in the CRM activity HTML', () => {
    const html = notesHtml(meeting(), NOTES);
    expect(html).toContain('<strong>Call with Cafe &amp; Co</strong>');
    expect(html).toContain('Agreed the &lt;b&gt;launch&lt;/b&gt; date.');
    expect(html).toContain('<li>Send the deck · owner: Asha · due: Friday</li>');
    expect(html).toContain('<strong>Objections</strong>');
    expect(html).not.toContain('Blockers');
  });

  it('shows a dash and no action list for empty notes', () => {
    const html = notesHtml(meeting(), { ...NOTES, summary: '', action_items: [], decisions: [], objections: [] });
    expect(html).toBe('<p><strong>Call with Cafe &amp; Co</strong></p><p>-</p>');
  });
});

describe('exportMeeting', () => {
  it('puts notes and the transcript in one Markdown document', () => {
    const doc = exportMeeting(meeting(), LINES, 'MARKDOWN');
    expect(doc.startsWith('# Call with Cafe & Co\n\n')).toBe(true);
    expect(doc).toContain('· Ravi');
    expect(doc).toContain('## Summary');
    expect(doc).toContain('## Transcript\n```\n[00:00:00] Asha: Hello team\n[00:01:05] The price is fine\n```');
  });

  it('says so when there are no notes or transcript yet, in plain text', () => {
    const doc = exportMeeting(meeting({ notes: null, started_at: null, scheduled_at: null }), [], 'TEXT');
    expect(doc.split('\n')[0]).toBe('Call with Cafe & Co');
    expect(doc).toContain('No notes yet.');
    expect(doc).toContain('TRANSCRIPT\nNo transcript yet.');
  });
});

describe('transcript text', () => {
  it('stamps lines with the meeting clock and the speaker only when known', () => {
    expect(stamp(3_725_000)).toBe('01:02:05');
    expect(asText(LINES)).toBe('[00:00:00] Asha: Hello team\n[00:01:05] The price is fine');
  });

  it('searches text and speaker in any case, and returns everything for a blank search', () => {
    expect(searchLines(LINES, '  PRICE ')).toEqual([LINES[1]]);
    expect(searchLines(LINES, 'asha')).toEqual([LINES[0]]);
    expect(searchLines(LINES, '')).toEqual(LINES);
    expect(searchLines(LINES, null)).toEqual(LINES);
    expect(searchLines(LINES, 'nobody')).toEqual([]);
  });
});

describe('speech source ids', () => {
  it('round-trips a meeting piece and refuses anything else', () => {
    const id = segmentSourceId('64b000000000000000000001', 12);
    expect(id).toBe('64b000000000000000000001:12');
    expect(parseSourceId(id)).toEqual({ meetingId: '64b000000000000000000001', index: 12 });
    expect(parseSourceId('../etc/passwd:1')).toBeNull();
    expect(parseSourceId('64b000000000000000000001:abc')).toBeNull();
  });

  it('names a piece file from the id and a padded index', () => {
    expect(segmentFileName('64b000000000000000000001', 3)).toBe('notetaker-64b000000000000000000001-0003.wav');
  });
});

describe('parseNotes', () => {
  it('reads the promised JSON, marks action items open and drops a malformed list', () => {
    const notes = parseNotes(
      JSON.stringify({ summary: ' Short ', decisions: ['A'], action_items: [{ text: 'Do it', owner: 'Asha', due: '' }], blockers: 'oops', requirements: [], objections: [], commitments: [], follow_ups: [], completed_work: [], outputs: [] })
    );
    expect(notes).toEqual({
      summary: 'Short',
      decisions: ['A'],
      action_items: [{ text: 'Do it', owner: 'Asha', due: '', done: false }],
      blockers: [],
      requirements: [],
      objections: [],
      commitments: [],
      follow_ups: [],
      completed_work: [],
      outputs: [],
    });
  });

  it('refuses a reply that is not JSON or has no summary', () => {
    expect(parseNotes('Here are the notes: ...')).toBeNull();
    expect(parseNotes(JSON.stringify({ decisions: [] }))).toBeNull();
  });
});

describe('calendar links', () => {
  it('takes the Meet link, from hangoutLink or the video entry point', () => {
    expect(meetLinkOf({ hangoutLink: 'https://meet.google.com/abc-defg-hij' })).toBe('https://meet.google.com/abc-defg-hij');
    expect(meetLinkOf({ conferenceData: { entryPoints: [{ entryPointType: 'phone', uri: 'tel:+1' }, { entryPointType: 'video', uri: 'https://meet.google.com/xyz-abcd-efg' }] } })).toBe(
      'https://meet.google.com/xyz-abcd-efg'
    );
  });

  it('ignores events without a joinable Meet link', () => {
    expect(meetLinkOf({})).toBe('');
    expect(meetLinkOf({ hangoutLink: 'https://zoom.us/j/1' })).toBe('');
  });

  it('reads the console from a calendar state purpose only', () => {
    expect(calendarSource('notetaker_calendar:CRM')).toBe('CRM');
    expect(calendarSource('notetaker_calendar:ADMIN')).toBeNull();
    expect(calendarSource('google_drive')).toBeNull();
    expect(calendarSource(null)).toBeNull();
  });
});
