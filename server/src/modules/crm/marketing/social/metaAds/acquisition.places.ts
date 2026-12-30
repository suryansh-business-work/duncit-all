import { ClubModel } from '@modules/clubs/club/club.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { ShortLinkModel } from '../../shortLink.model';
import { isLinkCode } from '../../shortLink.codes';
import { isDuncitHost } from '../../shortLink.destination';

/**
 * Which place an ad or message was recruiting for, read off where it sends
 * people: a club's own WhatsApp group, or a club's page, followed through a
 * duncit.com link. Names are read only when no link says. Every place comes
 * from the clubs themselves, and one that cannot be told is left unsaid.
 */

export const UNATTRIBUTED = 'Unattributed';
export const MULTIPLE_PLACES = 'Multiple locations';

export type LocationBasis = 'LINK' | 'NAME' | 'MULTIPLE' | 'NONE';

export interface Place {
  locality: string;
  city: string;
}

interface ClubPlace extends Place {
  name: string;
  slug: string;
  group: string;
  community: string;
}

export interface TrackedLink {
  code: string;
  label: string;
  destination_url: string;
  source: string;
  medium: string;
  click_count: number;
}

export interface PlaceBook {
  clubs: ClubPlace[];
  links: Map<string, TrackedLink>;
}

export interface Attribution {
  location: string;
  location_basis: LocationBasis;
  /** True when it sends people to a WhatsApp group, or its name says it recruits for one. */
  group_acquisition: boolean;
  evidence: string[];
  tracking_links: string[];
  /** Everything a topic is looked for in: names, link labels, addresses and club names. */
  searched: string;
}

const GROUP_JOIN_PHRASES = ['whatsapp group', 'group join', 'join group', 'group invite'];

/** Lower case, words apart, padded so that a whole-word search is a plain one. */
export const normalised = (text: string): string => ` ${text.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

const parsed = (raw: string): URL | null => {
  try {
    return new URL(raw.trim());
  } catch {
    return null;
  }
};

const segments = (url: URL): string[] => url.pathname.split('/').filter(Boolean);

/** The invite code of a WhatsApp group link, or ''. */
export function inviteCodeOf(raw: string): string {
  const url = parsed(raw);
  return url?.hostname === 'chat.whatsapp.com' ? (segments(url)[0] ?? '') : '';
}

/** The code of a duncit.com short link, or ''. */
function shortCodeOf(raw: string): string {
  const url = parsed(raw);
  if (!url || !isDuncitHost(url.hostname)) return '';
  const path = segments(url);
  return path.length === 1 && isLinkCode(path[0]) ? path[0] : '';
}

function clubSlugOf(raw: string): string {
  const url = parsed(raw);
  if (!url || !isDuncitHost(url.hostname)) return '';
  const path = segments(url);
  return path[0] === 'club' ? (path[1] ?? '') : '';
}

const LINK_FIELDS = 'code label destination_url source medium click_count';

/** Links that lead to a WhatsApp group, or are labelled as one that does. */
export const groupLinks = () =>
  ShortLinkModel.find({
    $or: [{ destination_url: { $regex: '^https://chat\\.whatsapp\\.com/' } }, { label: { $regex: 'whatsapp group', $options: 'i' } }],
  })
    .select(LINK_FIELDS)
    .lean<TrackedLink[]>();

/** The clubs, and the short links among the addresses asked about. */
export async function placeBook(urls: readonly string[], known: readonly TrackedLink[]): Promise<PlaceBook> {
  const codes = [...new Set(urls.map(shortCodeOf).filter(Boolean))];
  const [clubs, links] = await Promise.all([
    ClubModel.find({})
      .select('club_id club_name locality location_id club_whats_app_group_link club_whats_app_community_link')
      .lean(),
    codes.length > 0 ? ShortLinkModel.find({ code: { $in: codes } }).select(LINK_FIELDS).lean<TrackedLink[]>() : Promise.resolve([]),
  ]);
  const locations = await LocationModel.find({ _id: { $in: clubs.map((club) => club.location_id).filter(Boolean) } })
    .select('city location_name')
    .lean();
  const cities = new Map(locations.map((l) => [String(l._id), l.city || l.location_name]));
  return {
    clubs: clubs.map((club) => ({
      name: club.club_name,
      slug: club.club_id,
      locality: club.locality ?? '',
      city: cities.get(String(club.location_id)) ?? '',
      group: inviteCodeOf(club.club_whats_app_group_link ?? ''),
      community: inviteCodeOf(club.club_whats_app_community_link ?? ''),
    })),
    links: new Map([...known, ...links].map((link) => [link.code, link])),
  };
}

const labelOf = ({ locality, city }: Place): string => [locality, city].filter(Boolean).join(', ');

/** One place when they agree on it, their city when only that is shared. */
function placeOf(found: Place[], basis: 'LINK' | 'NAME') {
  const labels = [...new Set(found.map(labelOf).filter(Boolean))];
  if (labels.length === 0) return null;
  if (labels.length === 1) return { location: labels[0], location_basis: basis };
  const cities = new Set(found.map((place) => place.city));
  const [city] = cities;
  return cities.size === 1 && city ? { location: city, location_basis: basis } : { location: MULTIPLE_PLACES, location_basis: 'MULTIPLE' as const };
}

/** Localities named in the text, the longest first so "Raj Nagar Extension" is not also read as "Raj Nagar"; then cities. */
function namedPlaces(text: string, clubs: ClubPlace[]): Place[] {
  let rest = text;
  const found: Place[] = [];
  const byLength = clubs.filter((club) => club.locality).sort((a, b) => b.locality.length - a.locality.length);
  for (const club of byLength) {
    const needle = normalised(club.locality);
    if (!rest.includes(needle)) continue;
    found.push(club);
    rest = rest.replaceAll(needle, ' | ');
  }
  if (found.length > 0) return found;
  return clubs.filter((club) => club.city && text.includes(normalised(club.city))).map((club) => ({ locality: '', city: club.city }));
}

export function attribute(book: PlaceBook, urls: readonly string[], names: readonly string[]): Attribution {
  const links = urls.map((url) => book.links.get(shortCodeOf(url))).filter((link): link is TrackedLink => Boolean(link));
  const destinations = [...urls, ...links.map((link) => link.destination_url)];
  const invites = new Set(destinations.map(inviteCodeOf).filter(Boolean));
  const slugs = new Set(destinations.map(clubSlugOf).filter(Boolean));
  const exact = book.clubs.filter((club) => invites.has(club.group) || slugs.has(club.slug));
  const linked = exact.length > 0 ? exact : book.clubs.filter((club) => invites.has(club.community));

  const said = [...names, ...links.map((link) => link.label)].map(normalised).join('|');
  const saysGroup = GROUP_JOIN_PHRASES.some((phrase) => said.includes(normalised(phrase)));
  const evidence = [...(invites.size > 0 ? ['LINKS_TO_WHATSAPP_GROUP'] : []), ...(saysGroup ? ['NAME_SAYS_GROUP_JOIN'] : [])];
  const place = placeOf(linked, 'LINK') ?? placeOf(namedPlaces(said, book.clubs), 'NAME');

  return {
    ...(place ?? { location: UNATTRIBUTED, location_basis: 'NONE' as const }),
    group_acquisition: evidence.length > 0,
    evidence,
    tracking_links: [...new Set(links.map((link) => link.code))],
    searched: [said, ...linked.map((club) => normalised(club.name)), ...destinations.map(normalised)].join('|'),
  };
}
