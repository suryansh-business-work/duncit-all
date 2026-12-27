import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podSeatsAvailable } from '@modules/pods/pod/pod.seats';
import { plainPodText, podImages, podPlaceOf } from '@modules/pods/pod/pod.websitePage';
import { PUBLIC_POD_FILTER } from '@modules/pods/pod/pod.websiteRail';
import { getStoreSettings } from './storeSettings.model';

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 24;
const MAX_DESCRIPTION = 400;

/** The fields a pet pod's row reads, as `.lean()` hands them back. */
interface PetPodDoc {
  _id: unknown;
  pod_id: string;
  pod_title: string;
  pod_description?: string | null;
  pod_date_time: Date;
  pod_end_date_time?: Date | null;
  pod_type: string;
  pod_amount?: number | null;
  pod_images_and_videos?: unknown;
  zone_name?: string | null;
  club_id: unknown;
  venue_id?: unknown;
  location_id?: unknown;
  no_of_spots?: number | null;
  pod_attendees?: unknown[] | null;
  extra_seats?: number | null;
  available_perks?: string[] | null;
}

/** "High Tails Pet Cafe, Gomti Nagar, Lucknow": the parts that are known, each once. */
async function placeLine(doc: PetPodDoc): Promise<string> {
  const { venue_name: venue, locality, city } = await podPlaceOf(doc);
  return [...new Set([venue, locality, city].filter(Boolean))].join(', ');
}

async function petPodOut(doc: PetPodDoc, clubSlug: string, now: Date) {
  return {
    id: String(doc._id),
    title: doc.pod_title,
    description: plainPodText(doc.pod_description, MAX_DESCRIPTION),
    image_url: podImages(doc.pod_images_and_videos)[0] ?? '',
    starts_at: new Date(doc.pod_date_time).toISOString(),
    ends_at: doc.pod_end_date_time ? new Date(doc.pod_end_date_time).toISOString() : null,
    place: await placeLine(doc),
    price: doc.pod_type === 'FREE' ? 0 : doc.pod_amount ?? 0,
    // A pod with no capacity of its own never sells out.
    sold_out: (doc.no_of_spots ?? 0) > 0 && podSeatsAvailable(doc) === 0,
    ended: doc.pod_date_time <= now,
    perks: doc.available_perks ?? [],
    club_slug: clubSlug,
    pod_slug: doc.pod_id,
  };
}

/**
 * The upcoming pods of the clubs the operator picked, soonest first. Public, so
 * it carries only what the pod's own page shows any visitor, and only the pods
 * a public surface may show at all (PUBLIC_POD_FILTER). `includePast`: when
 * nothing is coming up, the latest pods that are over come back instead, marked
 * `ended`, so the page can show what a pet pod is like.
 */
export async function storePetPods(limit?: number | null, includePast?: boolean | null) {
  const { pet_pod_clubs: slugs } = await getStoreSettings();
  if (slugs.length === 0) return [];
  const clubs = await ClubModel.find({ club_id: { $in: slugs }, is_hidden: { $ne: true } }).select('club_id').lean();
  const slugOf = new Map(clubs.map((club) => [String(club._id), club.club_id]));
  const size = Math.min(Math.max(Math.trunc(limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT);
  const now = new Date();
  const podsOf = (when: { $gt: Date } | { $lte: Date }, order: 1 | -1) =>
    PodModel.find({ ...PUBLIC_POD_FILTER, club_id: { $in: clubs.map((club) => club._id) }, pod_date_time: when })
      .sort({ pod_date_time: order })
      .limit(size)
      .select(
        'pod_id pod_title pod_description pod_date_time pod_end_date_time pod_type pod_amount pod_images_and_videos zone_name club_id venue_id location_id no_of_spots pod_attendees extra_seats available_perks'
      )
      .lean<PetPodDoc[]>();
  const upcoming = await podsOf({ $gt: now }, 1);
  const docs = upcoming.length === 0 && includePast ? await podsOf({ $lte: now }, -1) : upcoming;
  return Promise.all(docs.map((doc) => petPodOut(doc, String(slugOf.get(String(doc.club_id))), now)));
}

/** The clubs the portal's pet-pods picker offers, by name. */
export async function storePodClubs() {
  const clubs = await ClubModel.find({ is_hidden: { $ne: true } }).select('club_id club_name').sort({ club_name: 1 }).lean();
  return clubs.map((club) => ({ slug: club.club_id, name: club.club_name }));
}
