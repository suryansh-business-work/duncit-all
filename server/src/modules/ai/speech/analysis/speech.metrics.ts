import type { TranscriptSegment } from '../speech.types';
import type { ConversationMetrics, SpeakerMetric } from './analysis.model';

/**
 * What can be measured from a transcript's times and words, without a model.
 * Anything that depends on who was speaking is null when the transcript does
 * not say: a speaker, an interruption or an overlap is never guessed.
 */

const LONG_PAUSE_MS = 3000;
/** Less than this is the edge of two words touching, not two people talking. */
const OVERLAP_MS = 300;
const MAX_ITEMS = 20;
const PHRASE_WORDS = 3;
const MIN_REPEATS = 3;

/** Hesitations, in the languages calls are in. "matlab", "actually" and the like count because they are said as fillers. */
const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'hmm', 'hmmm', 'er', 'erm', 'basically', 'actually', 'literally', 'matlab', 'मतलब', 'यानी', 'yaani', 'अच्छा', 'achha', 'haina', 'हैना', 'उम्म', 'हम्म', 'तो']);

const QUESTION_ENDS = ['?', '？', '؟'];

/** Words without the punctuation around them; a vowel sign is part of its word. */
export function plainWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}']+/u)
    .filter(Boolean);
}

function counted(items: readonly string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function pausesOf(segments: readonly TranscriptSegment[], durationMs: number) {
  const pauses: { at_ms: number; ms: number }[] = [];
  let heardUntil = 0;
  for (const segment of segments) {
    if (segment.start_ms - heardUntil >= LONG_PAUSE_MS) pauses.push({ at_ms: heardUntil, ms: segment.start_ms - heardUntil });
    heardUntil = Math.max(heardUntil, segment.end_ms);
  }
  if (durationMs - heardUntil >= LONG_PAUSE_MS) pauses.push({ at_ms: heardUntil, ms: durationMs - heardUntil });
  return pauses;
}

/** Time somebody was speaking, counting a moment two people share once. */
function speechMs(segments: readonly TranscriptSegment[]): number {
  let total = 0;
  let until = 0;
  for (const segment of segments) {
    const from = Math.max(segment.start_ms, until);
    if (segment.end_ms > from) total += segment.end_ms - from;
    until = Math.max(until, segment.end_ms);
  }
  return total;
}

function phrasesOf(segments: readonly TranscriptSegment[]): string[] {
  return segments.flatMap((segment) => {
    const words = plainWords(segment.text);
    return words.slice(0, Math.max(0, words.length - PHRASE_WORDS + 1)).map((_word, index) => words.slice(index, index + PHRASE_WORDS).join(' '));
  });
}

function speakersOf(segments: readonly TranscriptSegment[]): SpeakerMetric[] {
  const bySpeaker = new Map<string, SpeakerMetric>();
  for (const segment of segments) {
    const speaker = segment.speaker ?? '';
    const row = bySpeaker.get(speaker) ?? { speaker, speaking_ms: 0, share: 0, words: 0 };
    row.speaking_ms += Math.max(0, segment.end_ms - segment.start_ms);
    row.words += plainWords(segment.text).length;
    bySpeaker.set(speaker, row);
  }
  const total = [...bySpeaker.values()].reduce((sum, row) => sum + row.speaking_ms, 0);
  return [...bySpeaker.values()].map((row) => ({ ...row, share: total > 0 ? Math.round((row.speaking_ms * 100) / total) : 0 })).sort((a, b) => b.speaking_ms - a.speaking_ms);
}

/** Two different people talking at once. The second one is who came in. */
function overlapsOf(segments: readonly TranscriptSegment[]) {
  const overlaps: { at_ms: number; ms: number }[] = [];
  for (let index = 1; index < segments.length; index += 1) {
    const previous = segments[index - 1];
    const current = segments[index];
    const ms = Math.min(previous.end_ms, current.end_ms) - current.start_ms;
    if (previous.speaker !== current.speaker && ms >= OVERLAP_MS) overlaps.push({ at_ms: current.start_ms, ms });
  }
  return overlaps;
}

export interface MetricSource {
  segments: readonly TranscriptSegment[];
  duration_ms: number;
  timed: boolean;
}

/** Whether every line says who spoke it: the only case speaker figures are given in. */
export const knowsSpeakers = (segments: readonly TranscriptSegment[]): boolean =>
  segments.length > 0 && segments.every((segment) => segment.speaker) && new Set(segments.map((segment) => segment.speaker)).size > 1;

export function measure(source: MetricSource): ConversationMetrics {
  const segments = [...source.segments].sort((a, b) => a.start_ms - b.start_ms);
  const words = segments.flatMap((segment) => plainWords(segment.text));
  const duration = source.timed ? Math.max(source.duration_ms, segments.at(-1)?.end_ms ?? 0) : source.duration_ms;
  const speech = source.timed ? speechMs(segments) : 0;
  const speakers = source.timed && knowsSpeakers(segments);
  const overlaps = speakers ? overlapsOf(segments) : null;
  return {
    duration_ms: duration,
    speech_ms: speech,
    silence_ms: source.timed ? Math.max(0, duration - speech) : 0,
    words: words.length,
    words_per_minute: speech > 0 ? Math.round((words.length * 60_000) / speech) : null,
    long_pauses: source.timed ? pausesOf(segments, duration).slice(0, MAX_ITEMS) : [],
    filler_words: counted(words.filter((word) => FILLERS.has(word)))
      .slice(0, MAX_ITEMS)
      .map(([word, count]) => ({ word, count })),
    repeated_phrases: counted(phrasesOf(segments))
      .filter(([, count]) => count >= MIN_REPEATS)
      .slice(0, MAX_ITEMS)
      .map(([phrase, count]) => ({ phrase, count })),
    questions: segments.filter((segment) => QUESTION_ENDS.some((mark) => segment.text.trimEnd().endsWith(mark))).length,
    speakers: speakers ? speakersOf(segments) : null,
    overlaps: overlaps?.slice(0, MAX_ITEMS) ?? null,
    interruptions: overlaps?.length ?? null,
  };
}
