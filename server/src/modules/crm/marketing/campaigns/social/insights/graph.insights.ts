import { inSequence } from '@utils/in-sequence';
import type { MetricGap, Reading, SocialMetric } from './insight.types';
import { gapOf, numberIn, orGap, put, type Outcome } from './reading';

/** The answer Instagram, Facebook and Threads share: one entry per metric, its value wrapped one of a few ways. */
export interface GraphInsight {
  name?: string;
  values?: { value?: unknown; end_time?: string }[];
  total_value?: { value?: unknown };
  link_total_values?: { value?: unknown }[];
}

interface GraphPage {
  data?: GraphInsight[];
}

/** What came back for a metric, or why nothing did. */
type Told = GraphInsight | MetricGap;

/** Each metric asked for, and what was told of it. */
export type GraphAnswer = ReadonlyMap<string, Told>;

/** What every metric is when the account may not read any. */
export const withheld = (names: readonly string[]): GraphAnswer => new Map(names.map((name): [string, MetricGap] => [name, 'MISSING_PERMISSION']));

function answerOf(names: readonly string[], page: GraphPage): GraphAnswer {
  const found = new Map((page.data ?? []).map((one) => [one.name, one]));
  // Graph leaves out what it has nothing for yet, rather than sending a zero.
  return new Map(names.map((name): [string, Told] => [name, found.get(name) ?? 'NOT_YET']));
}

/**
 * Several metrics in one call. One the object does not have refuses the lot, so
 * each is then asked for alone: a metric Meta withdraws costs one figure, not all.
 */
export async function askGraph(names: readonly string[], ask: (metric: string) => Promise<GraphPage>): Promise<GraphAnswer> {
  try {
    return answerOf(names, await ask(names.join(',')));
  } catch (error) {
    const gap = gapOf(error);
    if (gap !== 'NOT_SUPPORTED' || names.length === 1) return new Map(names.map((name) => [name, gap]));
  }
  const alone = await inSequence(names, (name) => askGraph([name], ask));
  return new Map(alone.flatMap((answer) => [...answer]));
}

/**
 * A metric's one value, whichever way it came wrapped.
 * @returns the figure, or why there is none
 */
export function valueOf(answer: Told | undefined): Outcome {
  if (typeof answer !== 'object') return answer ?? 'NOT_YET';
  return orGap(answer.values?.[0]?.value ?? answer.total_value?.value);
}

/**
 * A metric that comes as a series, or as a total per link, added up.
 * @returns the figure, or why there is none
 */
export function sumOf(answer: Told | undefined): Outcome {
  if (typeof answer !== 'object') return answer ?? 'NOT_YET';
  const parts = [...(answer.values ?? []), ...(answer.link_total_values ?? []), ...(answer.total_value ? [answer.total_value] : [])];
  const numbers = parts.flatMap((part) => numberIn(part.value) ?? []);
  return numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) : 'NOT_YET';
}

/** Several of them as one figure; the ones that did not come are left out of it. */
export function together(answers: GraphAnswer, names: readonly string[]): Outcome {
  const outcomes = names.map((name) => sumOf(answers.get(name)));
  const numbers = outcomes.filter((outcome): outcome is number => typeof outcome === 'number');
  return numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) : outcomes[0];
}

/**
 * One kind out of a metric that comes broken down. A breakdown leaves out what is zero, so a kind that is not in one had none.
 * @returns the figure, or why there is none
 */
export function kindOf(answer: Told | undefined, kind: string): Outcome {
  if (typeof answer !== 'object') return answer ?? 'NOT_YET';
  const kinds = answer.values?.[0]?.value;
  return typeof kinds === 'object' && kinds !== null ? (numberIn((kinds as Record<string, unknown>)[kind]) ?? 0) : 'NOT_YET';
}

/** Milliseconds, as every watch time of Meta's comes, in seconds. */
const toSeconds = (outcome: Outcome): Outcome => (typeof outcome === 'number' ? Math.round(outcome / 100) / 10 : outcome);

/** Write metrics down as the figures they are, keeping a figure something else already gave. */
export function fill(reading: Reading, answers: GraphAnswer, names: Readonly<Record<string, SocialMetric>>, inMs = false): void {
  for (const [name, metric] of Object.entries(names)) {
    if (reading.figures[metric] !== undefined) continue;
    const outcome = valueOf(answers.get(name));
    put(reading, metric, inMs ? toSeconds(outcome) : outcome);
  }
}
