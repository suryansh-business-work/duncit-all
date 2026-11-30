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

/** Each metric asked for: what came back, or why nothing did. */
export type GraphAnswer = ReadonlyMap<string, GraphInsight | MetricGap>;

function answerOf(names: readonly string[], page: GraphPage): GraphAnswer {
  const found = new Map((page.data ?? []).map((one) => [one.name, one]));
  // Graph leaves out what it has nothing for yet, rather than sending a zero.
  return new Map(names.map((name): [string, GraphInsight | MetricGap] => [name, found.get(name) ?? 'NOT_YET']));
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
  const answers = new Map<string, GraphInsight | MetricGap>();
  for (const name of names) {
    for (const [key, answer] of await askGraph([name], ask)) answers.set(key, answer);
  }
  return answers;
}

/** A metric's one value, whichever way it came wrapped. */
export function valueOf(answer: GraphInsight | MetricGap | undefined): Outcome {
  if (typeof answer !== 'object') return answer ?? 'NOT_YET';
  return orGap(answer.values?.[0]?.value ?? answer.total_value?.value);
}

/** A metric that comes as a series, or as a total per link, added up. */
export function sumOf(answer: GraphInsight | MetricGap | undefined): Outcome {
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

/** One kind out of a metric that comes broken down. A breakdown leaves out what is zero, so a kind that is not in one had none. */
export function kindOf(answer: GraphInsight | MetricGap | undefined, kind: string): Outcome {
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
