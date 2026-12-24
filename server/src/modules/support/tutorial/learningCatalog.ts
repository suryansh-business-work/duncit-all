import { TutorialModel } from './tutorial.model';
import { DEFAULT_PAIR_LANGUAGE, playlistSlug, videoKey } from './learning.constants';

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
    .select('title language portal playlist pair_key thumbnail_url duration_sec size_bytes view_count like_count comment_count')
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
    view_count: doc.view_count ?? 0,
    like_count: doc.like_count ?? 0,
    comment_count: doc.comment_count ?? 0,
  }));
}

/** One entry per video, in the order its first recording appears. */
export function groupVideos(rows: readonly CatalogRow[], language: string = DEFAULT_PAIR_LANGUAGE): CatalogVideo[] {
  const groups = new Map<string, CatalogRow[]>();
  for (const row of rows) groups.set(row.key, [...(groups.get(row.key) ?? []), row]);
  return [...groups.entries()].map(([key, members]) => {
    const lead = members.find((row) => row.language === language) ?? members[0];
    const counts = members.reduce<VideoCounts>(
      (sum, row) => ({
        view_count: sum.view_count + row.view_count,
        like_count: sum.like_count + row.like_count,
        comment_count: sum.comment_count + row.comment_count,
      }),
      { view_count: 0, like_count: 0, comment_count: 0 }
    );
    return { key, portal: lead.portal, playlist: lead.playlist, slug: playlistSlug(lead.playlist), lead, rows: members, counts };
  });
}
