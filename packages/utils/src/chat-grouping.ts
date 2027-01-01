/**
 * How a chat room draws one person's run of messages — shared by mWeb and the
 * native app (rule 27): the name leads the run, the avatar closes it, and the
 * corners where two of their bubbles meet are tighter.
 */

/** What grouping reads of a line. A line carrying an `offer` is a card, never part of a run. */
export interface GroupableLine {
  user_id: unknown;
  offer?: unknown;
}

/** Where a line sits in its sender's run. */
export interface ChatGroupEdges {
  first: boolean;
  last: boolean;
}

/** The corner radii (px) of one bubble. */
export interface ChatBubbleCorners {
  topLeft: number;
  topRight: number;
  bottomLeft: number;
  bottomRight: number;
}

const ROUND = 20;
const JOINED = 7;
const TAIL = 5;

/** Two lines belong to one run: both there, one sender, neither of them a card. */
const joins = (a?: GroupableLine, b?: GroupableLine) =>
  a !== undefined && b !== undefined && String(a.user_id) === String(b.user_id) && !a.offer && !b.offer;

/** The run edges of `lines[index]`; `startsDay` says whether a line opens a new day. */
export function chatGroupEdges(
  lines: ReadonlyArray<GroupableLine>,
  index: number,
  startsDay: (index: number) => boolean,
): ChatGroupEdges {
  const line = lines[index];
  return {
    first: !joins(lines[index - 1], line) || startsDay(index),
    last: !joins(line, lines[index + 1]) || startsDay(index + 1),
  };
}

/** Rounded everywhere except the sender's side, where a run's bubbles meet and its last one tails off. */
export function chatBubbleCorners(mine: boolean, { first, last }: ChatGroupEdges): ChatBubbleCorners {
  const top = first ? ROUND : JOINED;
  const bottom = last ? TAIL : JOINED;
  return mine
    ? { topLeft: ROUND, bottomLeft: ROUND, topRight: top, bottomRight: bottom }
    : { topLeft: top, bottomLeft: bottom, topRight: ROUND, bottomRight: ROUND };
}

/**
 * Whether a line arrived after the room was opened — the only lines that animate
 * in. `since` is the newest line the room opened with; null while it loads.
 */
export const isNewerChatLine = (createdAt: string, since: string | null): boolean =>
  since !== null && Date.parse(createdAt) > Date.parse(since);

/** The letters on a room's tile in its header: the first of its first two words. */
export const chatRoomInitials = (title: string): string =>
  title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
