import type { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { CLUB_VISIBLE_FILTER } from '@utils/hidden';
import { findPublic } from '../websiteSearch.find';
import { categoryIdsNamed, locationIdsNamed } from '../websiteSearch.related';
import { snippetOf } from '../websiteSearch.text';
import type { WebsiteSearchProvider } from '../websiteSearch.types';
import { picture } from './media';

interface ClubRow {
  _id: Types.ObjectId;
  club_id: string;
  club_name: string;
  club_description?: string;
  locality?: string;
  club_feature_images_and_videos?: { url?: string; type?: string }[];
}

/** Listed clubs (the communities), by name, description, area, city or activity. */
export const searchClubs: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  const { docs, total } = await findPublic<ClubRow>(
    ClubModel,
    {
      base: { is_active: true, ...CLUB_VISIBLE_FILTER },
      titleFields: ['club_name'],
      elsewhere: async (_word, rx) => {
        const [categories, locations] = await Promise.all([categoryIdsNamed(rx), locationIdsNamed(rx)]);
        return [
          { club_description: rx },
          { locality: rx },
          { category_id: { $in: categories } },
          { super_category_id: { $in: categories } },
          { location_id: { $in: locations } },
        ];
      },
      sort: { club_name: 1 },
      select: 'club_id club_name club_description locality club_feature_images_and_videos',
    },
    words,
    limit
  );
  const hits = docs.map((club) => ({
    id: String(club._id),
    title: club.club_name,
    snippet: snippetOf(club.club_description, words),
    url: `${urls.mwebUrl}/club/${encodeURIComponent(club.club_id)}`,
    image_url: picture(club.club_feature_images_and_videos?.find((item) => (item.type ?? 'IMAGE') === 'IMAGE')?.url),
    place: club.locality ?? '',
    starts_at: '',
  }));
  return { total, hits };
};

interface VenueRow {
  _id: Types.ObjectId;
  venue_name: string;
  venue_type?: string;
  description?: string;
  locality?: string;
  city?: string;
  cover_image_url?: string;
}

/**
 * Approved venues. Only what the public venue page shows is read: a venue's
 * record also holds its owner's contact and bank details.
 */
export const searchVenues: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  const { docs, total } = await findPublic<VenueRow>(
    VenueModel,
    {
      base: { status: 'APPROVED', is_active: { $ne: false } },
      titleFields: ['venue_name'],
      elsewhere: (_word, rx) => [
        { venue_type: rx },
        { city: rx },
        { locality: rx },
        { description: rx },
        { amenities: rx },
        { 'venue_categories.super_category_name': rx },
        { 'venue_categories.category_name': rx },
        { 'venue_categories.sub_category_name': rx },
      ],
      sort: { venue_name: 1 },
      select: 'venue_name venue_type description locality city cover_image_url',
    },
    words,
    limit
  );
  const hits = docs.map((venue) => ({
    id: String(venue._id),
    title: venue.venue_name,
    snippet: snippetOf(venue.description || venue.venue_type, words),
    url: `${urls.mwebUrl}/venue/${String(venue._id)}`,
    image_url: picture(venue.cover_image_url),
    place: [venue.locality, venue.city].filter(Boolean).join(', '),
    starts_at: '',
  }));
  return { total, hits };
};
