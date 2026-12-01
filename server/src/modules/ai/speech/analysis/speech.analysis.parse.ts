import type { TranscriptSegment } from '../speech.types';
import type { QualityCriterion } from '../settings/speechSettings.defaults';
import { SEVERITIES, type ActionItem, type CriterionScore, type QuestionAnswer, type Severity, type Suggestion } from './analysis.model';

/**
 * Reading the model's answer into something worth storing. Every field is
 * trimmed and capped, every time is checked against the recording, and a
 * suggestion whose quote nobody said is dropped: the model may not invent a line.
 */

const MAX_TEXT = 3000;
const MAX_ITEM = 400;
const MAX_LIST = 15;

export interface ParsedAnalysis {
  summary: string;
  key_points: string[];
  questions: QuestionAnswer[];
  unresolved_questions: string[];
  objections: string[];
  requirements: string[];
  outcome: string;
  commitments: string[];
  action_items: ActionItem[];
  next_communication: string;
  suggestions: Suggestion[];
  criteria: CriterionScore[];
}

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max = MAX_ITEM): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const rows = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord).slice(0, MAX_LIST) : []);
const list = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [])
    .map((item) => text(item))
    .filter(Boolean)
    .slice(0, MAX_LIST);

/** A moment of the recording; anything outside it is nothing. */
function moment(value: unknown, durationMs: number): number | null {
  const ms = Math.round(Number(value) * 1000);
  return Number.isFinite(ms) && ms >= 0 && ms <= durationMs ? ms : null;
}

const letters = (value: string): string => [...value.toLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((match) => match[0]).join(' ');

/** The line a quote came from, so its time is the line's and not the model's guess. */
function lineOf(quote: string, segments: readonly TranscriptSegment[]): TranscriptSegment | undefined {
  const wanted = letters(quote);
  if (!wanted) return undefined;
  return segments.find((segment) => {
    const said = letters(segment.text);
    return said.length > 0 && (said.includes(wanted) || wanted.includes(said));
  });
}

const severityOf = (value: unknown): Severity => SEVERITIES.find((item) => item === text(value, 10).toUpperCase()) ?? 'LOW';

const percent = (value: unknown): number | null => {
  const parsed = Number(value);
  return value !== null && value !== '' && Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : null;
};

function suggestionOf(raw: Json, segments: readonly TranscriptSegment[], timed: boolean): Suggestion | null {
  const original = text(raw.original, MAX_ITEM);
  const line = lineOf(original, segments);
  const improved = text(raw.improved);
  if (!line || !improved) return null;
  return {
    at_ms: timed ? line.start_ms : null,
    original,
    issue: text(raw.issue),
    explanation: text(raw.explanation),
    improved,
    evidence: text(raw.evidence),
    severity: severityOf(raw.severity),
    confidence: percent(raw.confidence) ?? 50,
  };
}

function scoreOf(criterion: QualityCriterion, raw: Json | undefined, hasSpeakers: boolean): CriterionScore {
  const base = { key: criterion.key, label: criterion.label, weight: criterion.weight, override: null, override_note: '' };
  if (criterion.needs_speakers && !hasSpeakers) return { ...base, score: null, reason: '', unavailable: 'NEEDS_SPEAKERS' };
  const score = percent(raw?.score);
  if (score === null) return { ...base, score: null, reason: text(raw?.reason), unavailable: 'NO_EVIDENCE' };
  return { ...base, score, reason: text(raw?.reason), unavailable: '' };
}

export interface ParseContext {
  segments: readonly TranscriptSegment[];
  duration_ms: number;
  timed: boolean;
  has_speakers: boolean;
  criteria: readonly QualityCriterion[];
}

/** Null when the answer has no summary: there is nothing to show. */
export function parseAnalysis(content: string, context: ParseContext): ParsedAnalysis | null {
  let raw: unknown;
  try {
    raw = JSON.parse(content || '{}');
  } catch {
    return null;
  }
  if (!isRecord(raw)) return null;
  const summary = text(raw.summary, MAX_TEXT);
  if (!summary) return null;
  const at = (value: unknown) => (context.timed ? moment(value, context.duration_ms) : null);
  const scores = new Map(rows(raw.scores).map((row) => [text(row.key, 40), row]));
  return {
    summary,
    key_points: list(raw.key_points),
    questions: rows(raw.questions)
      .map((row) => ({ question: text(row.question), answer: text(row.answer), at_ms: at(row.at) }))
      .filter((row) => row.question),
    unresolved_questions: list(raw.unresolved_questions),
    objections: list(raw.objections),
    requirements: list(raw.requirements),
    outcome: text(raw.outcome),
    commitments: list(raw.commitments),
    action_items: rows(raw.action_items)
      .map((row) => ({ text: text(row.text), owner: text(row.owner, 80), due: text(row.due, 80), at_ms: at(row.at) }))
      .filter((row) => row.text),
    next_communication: text(raw.next_communication, MAX_TEXT),
    suggestions: rows(raw.suggestions)
      .map((row) => suggestionOf(row, context.segments, context.timed))
      .filter((row): row is Suggestion => row !== null),
    criteria: context.criteria.map((criterion) => scoreOf(criterion, scores.get(criterion.key), context.has_speakers)),
  };
}

/** The value that counts: a reviewer's, else the model's. */
export const countedScore = (row: CriterionScore): number | null => row.override ?? row.score;

/** The weighted score over what could be judged, and how much of the weight that was. */
export function totalScore(criteria: readonly CriterionScore[]): { score: number | null; coverage: number } {
  const judged = criteria.flatMap((row) => {
    const value = countedScore(row);
    return value === null ? [] : [{ value, weight: row.weight }];
  });
  const weight = judged.reduce((sum, row) => sum + row.weight, 0);
  const all = criteria.reduce((sum, row) => sum + row.weight, 0);
  if (weight === 0 || all === 0) return { score: null, coverage: 0 };
  return { score: Math.round(judged.reduce((sum, row) => sum + row.value * row.weight, 0) / weight), coverage: Math.round((weight * 100) / all) };
}
