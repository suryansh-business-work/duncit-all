/**
 * What the Learning media backfill would write, worked out from the rows alone.
 * Two recordings are paired only when their file names carry the same code
 * ("ADM-001.en.mp4" and "ADM-001.hi.mp4"), each in the language the row says,
 * both under one portal. Anything less certain is listed for a person to look
 * at and is never written. An existing pair_key or size is never replaced.
 */

export interface BackfillRow {
  id: string;
  title: string;
  portal: string | null;
  playlist: string | null;
  sort_order: number;
  language: string;
  pair_key: string | null;
  size_bytes: number;
  video_url: string;
  thumbnail_url: string;
}

export interface PairPlan {
  code: string;
  portal: string | null;
  /** The recordings that get the code as their pair_key (those without one). */
  ids: string[];
}

export interface UnsureRow {
  id: string;
  title: string;
  portal: string | null;
  playlist: string | null;
  sort_order: number;
  language: string;
  reason: string;
  /** Unpaired recordings of the other language at the same place in the same portal. */
  suggestions: string[];
}

export interface BackfillPlan {
  pairs: PairPlan[];
  already_paired: number;
  sizes: { id: string; size_bytes: number }[];
  /** Recordings with no size stored and none recorded for their upload. */
  no_size: string[];
  unsure: UnsureRow[];
}

const FILE_CODE = /([a-z]{3}-\d{3})\.(en|hi)(\.thumbnail)?\.[a-z0-9]+$/i;

export const storedLink = (url: string): string => url.split('?')[0];

function nameOf(url: string): { code: string; language: string } | null {
  const match = FILE_CODE.exec(storedLink(url));
  return match ? { code: match[1].toUpperCase(), language: match[2].toLowerCase() } : null;
}

/** The code a row's files name, or why none can be trusted. */
function codeOf(row: BackfillRow): { code: string } | { reason: string } {
  const video = nameOf(row.video_url);
  const picture = nameOf(row.thumbnail_url);
  const named = video ?? picture;
  if (!named) return { reason: 'No code in the file name' };
  if (video && picture && video.code !== picture.code) return { reason: 'The video and the thumbnail name different codes' };
  if (named.language !== row.language) return { reason: `The file name says ${named.language}, the row says ${row.language}` };
  return { code: named.code };
}

/** Why a code's recordings are not certainly one pair; null when they are. */
function doubt(code: string, members: BackfillRow[], keyUsers: ReadonlyMap<string, string[]>): string | null {
  if (members.length !== 2 || new Set(members.map((row) => row.language)).size !== 2) {
    return members.length === 1 ? 'Only one language carries this code' : 'More than one recording of a language carries this code';
  }
  if (members[0].portal !== members[1].portal) return 'The two languages are under different portals';
  if (members.some((row) => row.pair_key && row.pair_key !== code)) return 'A recording already has another pair key';
  const own = new Set(members.map((row) => row.id));
  return (keyUsers.get(code) ?? []).some((id) => !own.has(id)) ? 'The code is already the pair key of another recording' : null;
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string | null): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key) groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

function unsureRow(row: BackfillRow, reason: string, open: readonly BackfillRow[]): UnsureRow {
  const near = open.filter((other) => other.portal === row.portal && other.sort_order === row.sort_order && other.language !== row.language);
  return {
    id: row.id,
    title: row.title,
    portal: row.portal,
    playlist: row.playlist,
    sort_order: row.sort_order,
    language: row.language,
    reason,
    suggestions: near.map((other) => other.id),
  };
}

function planPairs(rows: readonly BackfillRow[]) {
  const named = rows.map((row) => ({ row, result: codeOf(row) }));
  const byCode = groupBy(named, ({ result }) => ('code' in result ? result.code : null));
  const keyUsers = new Map([...groupBy(rows, (row) => row.pair_key)].map(([key, users]) => [key, users.map((row) => row.id)]));
  const pairs: PairPlan[] = [];
  const doubtful: { row: BackfillRow; reason: string }[] = [];
  let already_paired = 0;

  for (const [code, entries] of byCode) {
    const members = entries.map((entry) => entry.row);
    const reason = doubt(code, members, keyUsers);
    const ids = members.filter((row) => !row.pair_key).map((row) => row.id);
    if (reason) doubtful.push(...members.filter((row) => !row.pair_key).map((row) => ({ row, reason })));
    else if (ids.length === 0) already_paired += 1;
    else pairs.push({ code, portal: members[0].portal, ids });
  }
  for (const { row, result } of named) {
    if ('reason' in result && !row.pair_key) doubtful.push({ row, reason: result.reason });
  }
  return { pairs, already_paired, doubtful };
}

export function planBackfill(rows: readonly BackfillRow[], sizeByLink: ReadonlyMap<string, number>): BackfillPlan {
  const { pairs, already_paired, doubtful } = planPairs(rows);
  const open = doubtful.map((entry) => entry.row);
  const unsized = rows.filter((row) => !row.size_bytes);
  const sizes = unsized.flatMap((row) => {
    const size_bytes = sizeByLink.get(storedLink(row.video_url));
    return size_bytes ? [{ id: row.id, size_bytes }] : [];
  });
  const sized = new Set(sizes.map((entry) => entry.id));
  return {
    pairs,
    already_paired,
    sizes,
    no_size: unsized.filter((row) => !sized.has(row.id)).map((row) => row.id),
    unsure: doubtful.map(({ row, reason }) => unsureRow(row, reason, open)),
  };
}
