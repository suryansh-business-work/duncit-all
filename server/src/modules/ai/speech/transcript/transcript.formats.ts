import { GraphQLError } from 'graphql';
import type { ExportFormat } from '../speech.constants';
import type { TranscriptSegment } from '../speech.types';

/** A transcript written out: plain text, timestamped text, words, JSON, SRT and VTT. */

export interface ExportSource {
  text: string;
  language: string;
  duration_ms: number;
  model: string;
  provider: string;
  timed: boolean;
  segments: readonly TranscriptSegment[];
  speaker_names: Readonly<Record<string, string>>;
}

export interface ExportedTranscript {
  content: string;
  mime_type: string;
  extension: string;
}

const pad = (value: number, size = 2): string => String(value).padStart(size, '0');

/** 01:02:03.456, with the separator a format wants before the milliseconds. */
export function clock(ms: number, separator: string): string {
  const whole = Math.max(0, Math.round(ms));
  const hours = Math.floor(whole / 3_600_000);
  const minutes = Math.floor((whole % 3_600_000) / 60_000);
  const seconds = Math.floor((whole % 60_000) / 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(whole % 1000, 3)}`;
}

const speakerOf = (segment: TranscriptSegment, names: Readonly<Record<string, string>>): string => {
  if (!segment.speaker) return '';
  return `${names[segment.speaker] || segment.speaker}: `;
};

const lineOf = (segment: TranscriptSegment, names: Readonly<Record<string, string>>): string => `${speakerOf(segment, names)}${segment.text}`;

/** A subtitle's text is one line of words: a blank line would end it, and "-->" would start another. */
const cueText = (text: string): string => text.replaceAll('-->', '→').split(/\s+/).join(' ').trim();

/** Players drop a cue that ends before it begins. */
const cueEnd = (segment: TranscriptSegment): number => Math.max(segment.end_ms, segment.start_ms + 1);

function srt(source: ExportSource): string {
  return source.segments
    .map((segment, index) => `${index + 1}\n${clock(segment.start_ms, ',')} --> ${clock(cueEnd(segment), ',')}\n${cueText(lineOf(segment, source.speaker_names))}\n`)
    .join('\n');
}

function vtt(source: ExportSource): string {
  const cues = source.segments.map((segment) => `${clock(segment.start_ms, '.')} --> ${clock(cueEnd(segment), '.')}\n${cueText(lineOf(segment, source.speaker_names))}\n`);
  return `WEBVTT\n\n${cues.join('\n')}`;
}

const timestamped = (source: ExportSource): string => source.segments.map((segment) => `[${clock(segment.start_ms, '.')}] ${lineOf(segment, source.speaker_names)}`).join('\n');

const words = (source: ExportSource): string =>
  ['start_ms\tend_ms\tword\tconfidence', ...source.segments.flatMap((segment) => segment.words.map((word) => `${word.start_ms}\t${word.end_ms}\t${word.text}\t${word.confidence ?? ''}`))].join('\n');

function json(source: ExportSource): string {
  const { text, language, duration_ms, model, provider } = source;
  return JSON.stringify({ text, language, duration_ms, model, provider, segments: source.segments.map((segment) => ({ ...segment, speaker_name: segment.speaker ? source.speaker_names[segment.speaker] || null : null })) }, null, 2);
}

const plain = (source: ExportSource): string =>
  source.segments.some((segment) => segment.speaker) ? source.segments.map((segment) => lineOf(segment, source.speaker_names)).join('\n') : source.text;

const WRITERS: Readonly<Record<ExportFormat, { write: (source: ExportSource) => string; mime: string; extension: string; needsTimes: boolean }>> = {
  TXT: { write: plain, mime: 'text/plain', extension: 'txt', needsTimes: false },
  JSON: { write: json, mime: 'application/json', extension: 'json', needsTimes: false },
  TIMESTAMPED: { write: timestamped, mime: 'text/plain', extension: 'txt', needsTimes: true },
  WORDS: { write: words, mime: 'text/tab-separated-values', extension: 'tsv', needsTimes: true },
  SRT: { write: srt, mime: 'application/x-subrip', extension: 'srt', needsTimes: true },
  VTT: { write: vtt, mime: 'text/vtt', extension: 'vtt', needsTimes: true },
};

export function exportTranscript(source: ExportSource, format: ExportFormat): ExportedTranscript {
  const writer = WRITERS[format];
  if (writer.needsTimes && !source.timed) {
    throw new GraphQLError('This transcript has no times, so subtitles cannot be made from it. Transcribe it with the local engine.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { content: writer.write(source), mime_type: writer.mime, extension: writer.extension };
}
