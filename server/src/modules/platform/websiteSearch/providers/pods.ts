import { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PUBLIC_POD_FILTER } from '@modules/pods/pod/pod.websiteRail';
import { NOT_TEST_EVENT } from '@modules/pods/pod/pod.events';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { CLUB_VISIBLE_FILTER } from '@utils/hidden';
import { findPublic } from '../websiteSearch.find';
import { categoryIdsNamed, locationIdsNamed } from '../websiteSearch.related';
import { snippetOf } from '../websiteSearch.text';
import type { WebsiteSearchProvider } from '../websiteSearch.types';
import { picture } from './media';

interface PodRow {
  _id: Types.ObjectId;
  pod_id: string;
  pod_title: string;
  pod_description?: string;
  pod_date_time: Date;
  zone_name?: string | null;
  club_id: Types.ObjectId;
  pod_images_and_videos?: { url?: string; type?: string }[];
}

interface ClubRef {
  _id: Types.ObjectId;
  club_id: string;
  club_name: string;
}

/** Pods still to come (or running now) that anyone may open, found by their own words, club, venue, area or activity. */
export const searchPods: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  // A pod is reached through its club's address, so only listed clubs' pods can be offered.
  const clubs = await ClubModel.find({ is_active: true, ...CLUB_VISIBLE_FILTER })
    .select('club_id club_name')
    .lean<ClubRef[]>();
  const now = new Date();
  const base = {
    $and: [
      { ...PUBLIC_POD_FILTER, ...NOT_TEST_EVENT, club_id: { $in: clubs.map((club) => club._id) } },
      { $or: [{ pod_end_date_time: { $gt: now } }, { pod_end_date_time: null, pod_date_time: { $gt: now } }] },
    ],
  };
  const elsewhere = async (_word: string, rx: RegExp) => {
    const [categories, venues, locations] = await Promise.all([
      categoryIdsNamed(rx),
      VenueModel.find({ venue_name: rx, status: 'APPROVED', is_active: { $ne: false } }).distinct('_id'),
      locationIdsNamed(rx),
    ]);
    const clubsNamed = await ClubModel.find({
      $or: [{ club_name: rx }, { category_id: { $in: categories } }, { super_category_id: { $in: categories } }],
    }).distinct('_id');
    return [
      { pod_hashtag: rx },
      { pod_description: rx },
      { zone_name: rx },
      { club_id: { $in: clubsNamed } },
      { venue_id: { $in: venues } },
      { location_id: { $in: locations } },
    ];
  };
  const { docs, total } = await findPublic<PodRow>(
    PodModel,
    {
      base,
      titleFields: ['pod_title'],
      elsewhere,
      sort: { pod_date_time: 1 },
      select: 'pod_id pod_title pod_description pod_date_time zone_name club_id pod_images_and_videos',
    },
    words,
    limit
  );
  const clubById = new Map(clubs.map((club) => [String(club._id), club]));
  const hits = docs.map((pod) => {
    // The query only matched pods of these clubs.
    const club = clubById.get(String(pod.club_id)) as ClubRef;
    const cover = pod.pod_images_and_videos?.find((item) => (item.type ?? 'IMAGE') === 'IMAGE');
    return {
      id: String(pod._id),
      title: pod.pod_title,
      snippet: snippetOf(pod.pod_description, words),
      url: `${urls.mwebUrl}/club/${encodeURIComponent(club.club_id)}/pod/${encodeURIComponent(pod.pod_id)}`,
      image_url: picture(cover?.url),
      place: [club.club_name, pod.zone_name].filter(Boolean).join(' · '),
      starts_at: new Date(pod.pod_date_time).toISOString(),
    };
  });
  return { total, hits };
};
