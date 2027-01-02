/**
 * Ordering by what a member picked in the sign-up survey. The server marks a
 * pod, club or category `matches_interests`; these lift the marked ones while
 * keeping the order each list already had. With nothing marked (signed out, no
 * picks, an older cached answer) the list comes back as it was.
 */
export interface InterestMarked {
  matches_interests?: boolean | null;
}

/** Comparator: marked before unmarked, 0 otherwise — chain the usual order after it. */
export function compareByInterest(a: InterestMarked, b: InterestMarked): number {
  return Number(b.matches_interests === true) - Number(a.matches_interests === true);
}

/** The marked items first; each half keeps its order. */
export function matchingFirst<T extends InterestMarked>(items: readonly T[]): T[] {
  return [...items].sort(compareByInterest);
}

/** The marked items when there are any, else all of them: what a suggestion is drawn from. */
export function preferMatching<T extends InterestMarked>(items: readonly T[]): T[] {
  const marked = items.filter((item) => item.matches_interests === true);
  return marked.length > 0 ? marked : [...items];
}
