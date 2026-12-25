import { TutorialModel } from './tutorial.model';
import { DEFAULT_PAIR_LANGUAGE, namesPlaylist, playlistSlug, videoKey } from './learning.constants';

/**
 * The Learning library as the reports see it: every published video filed under
 * a portal, and those grouped into VIDEOS — the English and Hindi recordings of
 * one video (same pair_key) are one video to learn, so finishing either counts.
 */
export interface CatalogRow {
  id: string;
  key: string;
  portal: string;
  playlist: string;
  title: string;
  language: string;
  thumbnail_url: string;
  duration_sec: number;
  size_bytes: number;
  sort_order: number;
  view_count: number;
  like_count: number;
  comment_count: number;
}

/** A video's numbers: its recordings' together. */
export interface VideoCounts {
  view_count: number;
  like_count: number;
  comment_count: number;
}

export interface CatalogVideo {
  key: string;
  portal: string;
  playlist: string;
  slug: string;
  /** The recording shown for the video: the preferred language, else the first. */
  lead: CatalogRow;
  rows: CatalogRow[];
  counts: VideoCounts;
}

/** Published videos filed under these portals (member and staff-only alike), in curated order. */
export async function loadCatalog(portals: readonly string[]): Promise<CatalogRow[]> {
  if (portals.length === 0) return [];
  const docs = await TutorialModel.find({ status: 'PUBLISHED', portal: { $in: portals } })
    .sort({ portal: 1, playlist: 1, sort_order: 1, created_at: -1, _id: 1 })
    .select('title language portal playlist pair_key thumbnail_url duration_sec size_bytes sort_order view_count like_count comment_count')
    .lean();
  return docs.map((doc) => ({
    id: String(doc._id),
    key: videoKey(doc),
    portal: doc.portal ?? '',
    playlist: doc.playlist ?? '',
    title: doc.title,
    language: doc.language,
    thumbnail_url: doc.thumbnail_url ?? '',
    duration_sec: doc.duration_sec ?? 0,
    size_bytes: doc.size_bytes ?? 0,
    sort_order: doc.sort_order ?? 0,
    view_count: doc.view_count ?? 0,
    like_count: doc.like_count ?? 0,
    comment_count: doc.comment_count ?? 0,
  }));
}

/** Each video's recordings, in the order its first one appears. */
function recordingsByKey(rows: readonly CatalogRow[]): Map<string, CatalogRow[]> {
  const groups = new Map<string, CatalogRow[]>();
  for (const row of rows) groups.set(row.key, [...(groups.get(row.key) ?? []), row]);
  return groups;
}

/** A playlist named differently in another language, and the name the preferred language uses for it. */
export interface PlaylistRename {
  portal: string;
  from: string;
  to: string;
}

const nameKey = (portal: string, playlist: string) => `${portal}\u0000${playlist}`;

/**
 * Playlist names differ by language ("External surveys" and its Hindi name).
 * The videos recorded in both say which is which, so a video that lacks the
 * preferred language can be listed with its neighbours instead of opening the
 * same playlist a second time. A name the preferred language itself uses is
 * never renamed, and where videos disagree the commonest answer wins.
 */
export function playlistRenames(rows: readonly CatalogRow[], language: string = DEFAULT_PAIR_LANGUAGE): PlaylistRename[] {
  const inUse = new Set(rows.filter((row) => row.language === language).map((row) => nameKey(row.portal, row.playlist)));
  const votes = new Map<string, { portal: string; from: string; to: Map<string, number> }>();
  for (const members of recordingsByKey(rows).values()) {
    const preferred = members.find((row) => row.language === language);
    if (!preferred?.playlist) continue;
    for (const other of members) {
      const key = nameKey(other.portal, other.playlist);
      if (!other.playlist || other.language === language || other.portal !== preferred.portal || inUse.has(key)) continue;
      const vote = votes.get(key) ?? { portal: other.portal, from: other.playlist, to: new Map<string, number>() };
      vote.to.set(preferred.playlist, (vote.to.get(preferred.playlist) ?? 0) + 1);
      votes.set(key, vote);
    }
  }
  return [...votes.values()].map(({ portal, from, to }) => ({ portal, from, to: [...to].sort((a, b) => b[1] - a[1])[0][0] }));
}

/** One entry per video, in the order its first recording appears. */
export function groupVideos(rows: readonly CatalogRow[], language: string = DEFAULT_PAIR_LANGUAGE): CatalogVideo[] {
  const renames = new Map(playlistRenames(rows, language).map((rename) => [nameKey(rename.portal, rename.from), rename.to]));
  return [...recordingsByKey(rows).entries()].map(([key, members]) => {
    const lead = members.find((row) => row.language === language) ?? members[0];
    const counts = members.reduce<VideoCounts>(
      (sum, row) => ({
        view_count: sum.view_count + row.view_count,
        like_count: sum.like_count + row.like_count,
        comment_count: sum.comment_count + row.comment_count,
      }),
      { view_count: 0, like_count: 0, comment_count: 0 }
    );
    const playlist = renames.get(nameKey(lead.portal, lead.playlist)) ?? lead.playlist;
    return { key, portal: lead.portal, playlist, slug: playlistSlug(playlist), lead, rows: members, counts };
  });
}

/**
 * The videos a link's playlist slug names: the playlist each is listed under, or,
 * when none is, any recording's own name (a link written in the other language).
 */
export function videosInPlaylist(videos: readonly CatalogVideo[], slug: string): CatalogVideo[] {
  const listed = videos.filter((video) => namesPlaylist(video.playlist, slug));
  return listed.length > 0 ? listed : videos.filter((video) => video.rows.some((row) => namesPlaylist(row.playlist, slug)));
}
