import { measure, plainWords } from '../../analysis/speech.metrics';
import { parseAnalysis, totalScore } from '../../analysis/speech.analysis.parse';
import { backoffMs } from '../../job/speech.run';
import { criteriaSchema, speechSettingsSchema } from '../../settings/speechSettings.schema';
import { DEFAULT_CRITERIA, SPEECH_SETTINGS_DEFAULTS } from '../../settings/speechSettings.defaults';
import { plainLanguage } from '../../speech.interactive';
import type { TranscriptSegment } from '../../speech.types';
import { clock, exportTranscript, type ExportSource } from '../../transcript/transcript.formats';
import { redactText } from '../../transcript/transcript.redact';
import { isTwilioRecording } from '@modules/crm/call/call.speech.request';

const line = (start_ms: number, end_ms: number, text: string, speaker: string | null = null): TranscriptSegment => ({ start_ms, end_ms, text, speaker, confidence: 0.9, words: [] });

describe('writing a transcript out', () => {
  const source: ExportSource = {
    text: 'Namaste ji. Book it.',
    language: 'hi',
    duration_ms: 3_661_500,
    model: 'small',
    provider: 'LOCAL_WHISPER',
    timed: true,
    speaker_names: { SPEAKER_1: 'Asha' },
    segments: [{ ...line(0, 1500, 'Namaste ji.', 'SPEAKER_1'), words: [{ start_ms: 0, end_ms: 700, text: 'Namaste', confidence: 0.5 }] }, line(3_661_000, 3_661_000, 'Book\n\nit --> now.', 'SPEAKER_2')],
  };

  it('times subtitles to the millisecond, past an hour too', () => {
    expect(clock(3_661_500, ',')).toBe('01:01:01,500');
    expect(clock(-5, '.')).toBe('00:00:00.000');
  });

  it('writes SRT and VTT a player accepts: one line of text, no stray arrow, never ending before it starts', () => {
    expect(exportTranscript(source, 'SRT').content).toBe('1\n00:00:00,000 --> 00:00:01,500\nAsha: Namaste ji.\n\n2\n01:01:01,000 --> 01:01:01,001\nSPEAKER_2: Book it → now.\n');
    expect(exportTranscript(source, 'VTT').content.startsWith('WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nAsha: Namaste ji.')).toBe(true);
  });

  it('writes text, times, words and JSON', () => {
    expect(exportTranscript(source, 'TXT').content).toBe('Asha: Namaste ji.\nSPEAKER_2: Book\n\nit --> now.');
    expect(exportTranscript({ ...source, segments: [line(0, 1, 'x')] }, 'TXT').content).toBe(source.text);
    expect(exportTranscript(source, 'TIMESTAMPED').content.split('\n')[0]).toBe('[00:00:00.000] Asha: Namaste ji.');
    expect(exportTranscript(source, 'WORDS').content).toBe('start_ms\tend_ms\tword\tconfidence\n0\t700\tNamaste\t0.5');
    const json = JSON.parse(exportTranscript(source, 'JSON').content);
    expect(json.segments.map((row: { speaker_name: string | null }) => row.speaker_name)).toEqual(['Asha', null]);
  });

  it('refuses subtitles from a transcript without times instead of inventing them', () => {
    for (const format of ['SRT', 'VTT', 'TIMESTAMPED', 'WORDS'] as const) expect(() => exportTranscript({ ...source, timed: false }, format)).toThrow('no times');
    expect(exportTranscript({ ...source, timed: false }, 'JSON').mime_type).toBe('application/json');
  });
});

describe('masking', () => {
  it.each([
    ['call 98765 43210 now', 'call [number] now'],
    ['card 4111-1111-1111-1111', 'card [number]'],
    ['mail a.b@duncit.com please', 'mail [email] please'],
    ['PAN ABCDE1234F ok', 'PAN [id] ok'],
    ['500 rupees at 5:30 for 12 people', '500 rupees at 5:30 for 12 people'],
    ['order 123456789', 'order 123456789'],
    ['name@ home', 'name@ home'],
  ])('%s', (said, kept) => expect(redactText(said)).toBe(kept));
});

describe('measuring a conversation', () => {
  it('counts Hindi words whole, vowel signs and all', () => {
    expect(plainWords('नमस्ते जी, booking confirm!')).toEqual(['नमस्ते', 'जी', 'booking', 'confirm']);
  });

  it('finds pauses, fillers, repeats and questions from times and words', () => {
    const metrics = measure({ timed: true, duration_ms: 20_000, segments: [line(5000, 6000, 'matlab kya hai?'), line(0, 2000, 'um ek do teen'), line(6000, 7000, 'ek do teen'), line(7000, 8000, 'ek do teen')] });
    expect(metrics).toMatchObject({ speech_ms: 5000, silence_ms: 15_000, questions: 1, words: 13, words_per_minute: 156 });
    expect(metrics.long_pauses).toEqual([{ at_ms: 2000, ms: 3000 }, { at_ms: 8000, ms: 12_000 }]);
    expect(metrics.filler_words).toEqual([{ word: 'matlab', count: 1 }, { word: 'um', count: 1 }]);
    expect(metrics.repeated_phrases).toEqual([{ phrase: 'ek do teen', count: 3 }]);
  });

  it('says nothing about speakers it does not know', () => {
    const unknown = { speakers: null, overlaps: null, interruptions: null };
    expect(measure({ timed: true, duration_ms: 1, segments: [line(0, 1, 'a', 'S1'), line(1, 2, 'b')] })).toMatchObject(unknown);
    expect(measure({ timed: true, duration_ms: 1, segments: [line(0, 1, 'a', 'S1')] })).toMatchObject(unknown);
    expect(measure({ timed: false, duration_ms: 9, segments: [line(0, 0, 'a b')] })).toMatchObject({ ...unknown, speech_ms: 0, words_per_minute: null, long_pauses: [], words: 2 });
    expect(measure({ timed: true, duration_ms: 0, segments: [] })).toMatchObject({ words: 0, duration_ms: 0 });
  });

  it('shares the time and sees who came in over whom when it does', () => {
    const metrics = measure({ timed: true, duration_ms: 4000, segments: [line(0, 3000, 'one two', 'S1'), line(2500, 3500, 'three', 'S2'), line(3400, 3600, 'x', 'S1')] });
    expect(metrics.speakers).toEqual([{ speaker: 'S1', speaking_ms: 3200, share: 76, words: 3 }, { speaker: 'S2', speaking_ms: 1000, share: 24, words: 1 }]);
    expect(metrics).toMatchObject({ overlaps: [{ at_ms: 2500, ms: 500 }], interruptions: 1, speech_ms: 3600 });
  });
});

describe('reading the model’s answer', () => {
  const context = { segments: [line(1000, 2000, 'Price kya hai?')], duration_ms: 3000, timed: true, has_speakers: false, criteria: DEFAULT_CRITERIA };

  it('keeps only what is on the recording', () => {
    const parsed = parseAnalysis(
      JSON.stringify({
        summary: ' ok ',
        questions: [{ question: 'Price?', answer: '', at: 1 }, { question: '' }, 'x'],
        action_items: [{ text: 'Send price', at: 99 }, { text: '' }],
        suggestions: [{ original: 'price kya hai', improved: 'Kya main price bata doon?', severity: 'nope', confidence: 'x' }, { original: 'Price kya hai?', improved: '' }, { original: '', improved: 'y' }],
        scores: [{ key: 'clarity', score: 140, reason: 'r' }, { key: 'product', score: null, reason: 'nothing said' }, { key: 'questions', score: 10 }],
        key_points: ['a', 4, ''],
      }),
      context
    );
    expect(parsed).toMatchObject({ summary: 'ok', key_points: ['a'], questions: [{ question: 'Price?', answer: '', at_ms: 1000 }], action_items: [{ text: 'Send price', at_ms: null }] });
    expect(parsed?.suggestions).toEqual([expect.objectContaining({ at_ms: 1000, severity: 'LOW', confidence: 50 })]);
    const byKey = Object.fromEntries((parsed?.criteria ?? []).map((row) => [row.key, row]));
    expect(byKey.clarity.score).toBe(100);
    expect(byKey.product).toMatchObject({ score: null, unavailable: 'NO_EVIDENCE', reason: 'nothing said' });
    expect(byKey.questions).toMatchObject({ score: null, unavailable: 'NEEDS_SPEAKERS' });
  });

  it('gives no times to a transcript that has none', () => {
    const parsed = parseAnalysis(JSON.stringify({ summary: 's', questions: [{ question: 'q', at: 1 }], suggestions: [{ original: 'price kya hai', improved: 'x' }] }), { ...context, timed: false });
    expect([parsed?.questions[0].at_ms, parsed?.suggestions[0].at_ms]).toEqual([null, null]);
  });

  it.each(['not json', '[]', '{}', '{"summary":""}', ''])('refuses %p', (content) => expect(parseAnalysis(content, context)).toBeNull());

  it('scores over what was judged, and says how much that was', () => {
    const row = (key: string, weight: number, score: number | null, override: number | null = null) => ({ key, label: key, weight, score, override, reason: '', unavailable: '', override_note: '' });
    expect(totalScore([row('a', 30, 80), row('b', 10, 40), row('c', 60, null)])).toEqual({ score: 70, coverage: 40 });
    expect(totalScore([row('a', 30, 80, 0)])).toEqual({ score: 0, coverage: 100 });
    expect(totalScore([row('a', 30, null)])).toEqual({ score: null, coverage: 0 });
    expect(totalScore([])).toEqual({ score: null, coverage: 0 });
  });
});

describe('the rules of the settings', () => {
  it('ship with weights that add up to 100 and values the form accepts', () => {
    expect(DEFAULT_CRITERIA.reduce((sum, row) => sum + row.weight, 0)).toBe(100);
    const { integrations: _integrations, ...defaults } = SPEECH_SETTINGS_DEFAULTS;
    expect(speechSettingsSchema.safeParse(defaults).success).toBe(true);
  });

  it('refuse a repeated key, an empty list and a half order of providers', () => {
    expect(criteriaSchema.safeParse([{ ...DEFAULT_CRITERIA[0], weight: 50 }, { ...DEFAULT_CRITERIA[0], weight: 50 }]).success).toBe(false);
    expect(criteriaSchema.safeParse([]).success).toBe(false);
    const { integrations: _integrations, ...defaults } = SPEECH_SETTINGS_DEFAULTS;
    expect(speechSettingsSchema.safeParse({ ...defaults, provider_priority: ['SARVAM', 'SARVAM', 'OPENAI'] }).success).toBe(false);
  });
});

it('waits longer after each try, up to half an hour', () => {
  expect([1, 2, 3, 20].map(backoffMs)).toEqual([30_000, 60_000, 120_000, 1_800_000]);
});

it.each([
  ['hi-IN', 'hi'],
  ['HINGLISH', 'hinglish'],
  ['', 'auto'],
  [undefined, 'auto'],
  ['xx<script>', 'auto'],
])('reads the language %p as %s', (given, read) => expect(plainLanguage(given)).toBe(read));

it('sends Twilio’s credentials to Twilio only', () => {
  expect(isTwilioRecording('https://api.twilio.com/2010/Recordings/RE1.mp3')).toBe(true);
  for (const other of ['http://api.twilio.com/x', 'https://api.twilio.com.evil.example/x', 'https://evil.example/api.twilio.com', 'x']) expect(isTwilioRecording(other)).toBe(false);
});
