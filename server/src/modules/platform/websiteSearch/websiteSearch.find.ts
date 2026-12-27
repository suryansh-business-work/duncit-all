import type { SortOrder, Types } from 'mongoose';
import { wordRegex } from './websiteSearch.text';

export type Clause = Record<string, unknown>;

export interface FindPlan {
  /** What makes a record public at all. */
  base: Clause;
  /** The fields a record's name lives in: a match here is listed first. */
  titleFields: string[];
  /** Every other place one word may be found: more fields, or ids of related records. */
  elsewhere: (word: string, rx: RegExp) => Clause[] | Promise<Clause[]>;
  sort: Record<string, SortOrder>;
  select: string;
}

/** The little of a Mongoose model a search reads, whatever its documents are. */
interface SearchableModel {
  find(filter: Clause): {
    sort(sort: Record<string, SortOrder>): {
      limit(size: number): { select(fields: string): { lean<R>(): PromiseLike<R> } };
    };
  };
  countDocuments(filter: Clause): PromiseLike<number>;
}

/**
 * The public records of one collection holding every word, name matches first.
 * Two reads rather than a score: the records named for the search, then (only
 * if there is room) the ones that mention it anywhere else.
 */
export async function findPublic<T extends { _id: unknown }>(
  model: SearchableModel,
  plan: FindPlan,
  words: readonly string[],
  limit: number
): Promise<{ docs: T[]; total: number }> {
  const titleMatch: Clause[] = [];
  const anywhere: Clause[] = [];
  for (const word of words) {
    const rx = wordRegex(word);
    const inTitle = plan.titleFields.map((field) => ({ [field]: rx }));
    titleMatch.push({ $or: inTitle });
    anywhere.push({ $or: [...inTitle, ...(await plan.elsewhere(word, rx))] });
  }
  const run = (clauses: Clause[], size: number) =>
    model
      .find({ $and: [plan.base, ...clauses] })
      .sort(plan.sort)
      .limit(size)
      .select(plan.select)
      .lean<T[]>();

  const named = await run(titleMatch, limit);
  const room = limit - named.length;
  const others = room > 0 ? await run([...anywhere, { _id: { $nin: named.map((d) => d._id as Types.ObjectId) } }], room) : [];
  const total = await model.countDocuments({ $and: [plan.base, ...anywhere] });
  return { docs: [...named, ...others], total };
}
