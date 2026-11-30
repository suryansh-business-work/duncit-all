import type { CampaignPerson } from '../campaignPeople';
import type { SkipReason } from '../campaign.types';

/** One person a channel will write to, and on what. */
export interface Planned {
  person: CampaignPerson;
  address: string;
  name: string;
}

/** One person it will not, and why. */
export interface Skipped extends Planned {
  reason: SkipReason;
}

/**
 * What a channel makes of an audience. The audience check counts it and the send
 * stores it, so what a marketer was told is what happens.
 */
export interface ReachPlan {
  send: Planned[];
  skip: Skipped[];
}

export const skipped = (person: CampaignPerson, reason: SkipReason, address = '', name = person.name): Skipped => ({ person, reason, address, name });

/** How many each reason leaves out, most first. */
export function skipCounts(skip: readonly Skipped[]): { reason: SkipReason; count: number }[] {
  const counts = new Map<SkipReason, number>();
  for (const { reason } of skip) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

/** How many ids, addresses or numbers one query asks about. */
const CHUNK = 5_000;

export function chunks<T>(items: readonly T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** The answers to one question asked about many values, a chunk at a time. */
export async function askInChunks<T, R>(items: readonly T[], ask: (chunk: T[]) => Promise<readonly R[]>): Promise<R[]> {
  const answers: R[] = [];
  for (const chunk of chunks(items)) answers.push(...(await ask(chunk)));
  return answers;
}
