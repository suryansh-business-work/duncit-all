import type { ProviderTranscript, TranscriptSegment } from '../speech.types';

/**
 * Masking what a transcript should not keep: card, Aadhaar, PAN and phone
 * numbers, and emails. The shape of the sentence stays; the number does not.
 *
 * Words are blanked in a redacted line rather than matched one by one: a number
 * spoken in pieces is several words, and half of a card number is still a leak.
 */

const isDigit = (ch: string): boolean => ch >= '0' && ch <= '9';

interface Run {
  start: number;
  end: number;
  digits: number;
}

/** Stretches of digits, spaces and dashes: how a spoken or typed number looks. */
function digitRuns(text: string): Run[] {
  const runs: Run[] = [];
  let run: Run | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (isDigit(ch)) {
      run ??= { start: index, end: index, digits: 0 };
      run.digits += 1;
      run.end = index + 1;
    } else if (run && ch !== ' ' && ch !== '-') {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs;
}

/** Ten digits is a phone number, twelve an Aadhaar, thirteen or more a card. Shorter is a price, a time, an order. */
const SENSITIVE_DIGITS = 10;

function maskNumbers(text: string): string {
  const runs = digitRuns(text).filter((run) => run.digits >= SENSITIVE_DIGITS);
  return runs.reduceRight((out, run) => `${out.slice(0, run.start)}[number]${out.slice(run.end)}`, text);
}

const PAN = /\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g;

/** Token by token: an email has one @ with a dot after it. */
function maskEmails(text: string): string {
  return text
    .split(' ')
    .map((token) => {
      const at = token.indexOf('@');
      return at > 0 && token.indexOf('.', at) > at + 1 ? '[email]' : token;
    })
    .join(' ');
}

export function redactText(text: string): string {
  return maskEmails(maskNumbers(text)).replaceAll(PAN, '[id]');
}

function redactSegment(segment: TranscriptSegment): TranscriptSegment {
  const text = redactText(segment.text);
  return text === segment.text ? segment : { ...segment, text, words: [] };
}

export function redactTranscript(transcript: ProviderTranscript): ProviderTranscript {
  return { ...transcript, text: redactText(transcript.text), segments: transcript.segments.map(redactSegment) };
}
