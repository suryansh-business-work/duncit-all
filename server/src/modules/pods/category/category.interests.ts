/**
 * What a member picked in the sign-up survey, as the discovery reads use it:
 * content on their picks is listed FIRST. Nothing is filtered out, and a caller
 * with no picks gets exactly the order everybody else gets.
 *
 * A category matches when it is on the branch of a pick: the pick itself,
 * anything filed under it, or what it is filed under (short of the super
 * category). A sibling of a pick does not match.
 */
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { requestIdentity } from '@observability/requestIdentity';
import { UserInterestModel } from '@modules/access/user/relations';
import { CategoryModel } from './category.model';

/** The member apps. A console reading `clubs` or `pods` keeps its own order,
 * whatever the staff member behind it once picked for themselves. */
const MEMBER_SURFACES: ReadonlySet<string> = new Set(['MWEB', 'NATIVE']);

export interface InterestClub {
  category_id?: unknown;
  super_category_id?: unknown;
}

export interface ViewerInterests {
  /** The picks in a stable order: what a shared cache entry is keyed by. */
  signature: string;
  matchesCategory(id: unknown): boolean;
  matchesClub(club: InterestClub | null | undefined): boolean;
}

async function matchedCategoryIds(picks: readonly string[]): Promise<Set<string>> {
  const categories = await CategoryModel.find({}).select('parent_id level').lean();
  const byId = new Map(categories.map((c) => [String(c._id), c]));
  const childrenOf = new Map<string, string[]>();
  for (const category of categories) {
    const parent = String(category.parent_id ?? '');
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), String(category._id)]);
  }

  const matched = new Set(picks);
  // Downward first, so the walk upward can never pull in a pick's siblings.
  const queue = [...picks];
  while (queue.length > 0) {
    for (const child of childrenOf.get(queue.pop() as string) ?? []) {
      if (!matched.has(child)) {
        matched.add(child);
        queue.push(child);
      }
    }
  }
  for (const pick of picks) {
    let parent = byId.get(String(byId.get(pick)?.parent_id));
    while (parent && parent.level !== 'SUPER' && !matched.has(String(parent._id))) {
      matched.add(String(parent._id));
      parent = byId.get(String(parent.parent_id));
    }
  }
  return matched;
}

async function load(ctx: GraphQLContext): Promise<ViewerInterests | null> {
  const userId = ctx.user?.id;
  if (!userId || !Types.ObjectId.isValid(userId)) return null;
  if (!MEMBER_SURFACES.has(requestIdentity.current()?.surface ?? '')) return null;
  const rows = await UserInterestModel.find({ user_id: new Types.ObjectId(userId) })
    .select('-_id interest_category_id')
    .lean();
  if (rows.length === 0) return null;
  const picks = rows.map((row) => String(row.interest_category_id)).sort((a, b) => a.localeCompare(b));
  const matched = await matchedCategoryIds(picks);
  const matchesCategory = (id: unknown) => matched.has(String(id));
  return {
    signature: picks.join(','),
    matchesCategory,
    matchesClub: (club) => matchesCategory(club?.category_id) || matchesCategory(club?.super_category_id),
  };
}

const perRequest = new WeakMap<GraphQLContext, Promise<ViewerInterests | null>>();

/**
 * The caller's interests, read once per request however many rows ask. Null for
 * a signed-out caller, a console and a member who picked nothing.
 */
export function viewerInterests(ctx: GraphQLContext): Promise<ViewerInterests | null> {
  let found = perRequest.get(ctx);
  if (!found) {
    found = load(ctx);
    perRequest.set(ctx, found);
  }
  return found;
}

/** Matching rows first; each half keeps the order it arrived in. */
export function matchedFirst<T>(rows: readonly T[], isMatch: (row: T, index: number) => boolean): T[] {
  const first: T[] = [];
  const rest: T[] = [];
  rows.forEach((row, index) => (isMatch(row, index) ? first : rest).push(row));
  return [...first, ...rest];
}
