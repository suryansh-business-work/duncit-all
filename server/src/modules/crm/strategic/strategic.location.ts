import type { GeocodedAddress, GeoPoint } from '@modules/platform/location/location.geo';
import { discoveryReader } from '@modules/crm/marketing/igLeads/igLead.discovery';
import type { PlaceHit } from '@modules/crm/marketing/igLeads/igLead.serper';
import { duplicatePhoneKey, websiteKey } from '@modules/crm/leadDuplicate/leadDuplicate.match';
import { leadPlace, placeResolver } from '@modules/crm/leadGeo/leadGeo.place';
import type { CentreKind, LocationSource } from './strategic.constants';
import { entityById, leadLocated, locatedSet, partnerPlace, type Located } from './strategic.entities';
import { recordFacts } from './strategic.evidence';
import { StrategicEntityModel, type StrategicEntityDoc } from './strategic.model';
import { identityOf, loadProfile, type PublicIdentity, type StrategicProfile } from './strategic.profile';
import { cachedAddress, cachedPlaces, cachedWeb, readPages, webPages, type PageText, type ProvenFact } from './strategic.reader';

/**
 * Where a research is centred. Sources are tried in the order the product
 * asks for and the first that gives an exact point wins; a locality is kept
 * only as a labelled fallback, and a city centre is never used at all. Every
 * point comes from a saved coordinate or from Google: the AI only points at an
 * address printed on a page, which Google then has to recognise.
 */

const FRESH_MS = 30 * 24 * 60 * 60 * 1000;

const plain = (value: string) => value.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The geocoded place is in the city we expect; unknown on either side cannot disagree. */
function sameCity(found: GeocodedAddress, city: string): boolean {
  const wanted = plain(city);
  return !wanted || [found.city, found.district, found.address].some((part) => plain(part).includes(wanted));
}

const CENTRE_OF: Readonly<Record<LocationSource, CentreKind>> = {
  BUSINESS_COORDINATES: 'PERMANENT',
  PARTNER_ADDRESS: 'PERMANENT',
  CRM_ADDRESS: 'VERIFIED_VENUE',
  GOOGLE_MAPS: 'PERMANENT',
  WEBSITE: 'PERMANENT',
  INSTAGRAM: 'PERMANENT',
  EVENT_VENUE: 'HISTORICAL_EVENT',
  LOCALITY: 'APPROXIMATE',
};

function locatedFrom(found: GeocodedAddress, source: LocationSource, label: string): Located {
  const { address, district, state, postal_code } = found;
  return { point: found.point, place: { address, district, state, postal_code, precision: 'EXACT', source, centre_kind: CENTRE_OF[source], label, verified_at: new Date() } };
}

/** An address as a point, when Google knows the very building and it is in the right city. */
export async function exactAddress(address: string, city: string, source: LocationSource, label: string): Promise<Located | null> {
  const query = address && city && !plain(address).includes(plain(city)) ? `${address}, ${city}` : address;
  const found = query ? await cachedAddress(query) : null;
  return found?.precision === 'EXACT' && sameCity(found, city) ? locatedFrom(found, source, label) : null;
}

/** A listing is this business when it carries its phone or website; for a place, its exact name in the city will do. */
export function isSameListing(hit: PlaceHit, identity: PublicIdentity, business: { name: string; city: string; isPlace: boolean }): boolean {
  const phone = duplicatePhoneKey(hit.phone);
  if (phone && identity.phones.some((own) => duplicatePhoneKey(own) === phone)) return true;
  const site = websiteKey(hit.website);
  if (site && site === websiteKey(identity.website)) return true;
  return business.isPlace && plain(hit.title) === plain(business.name) && Boolean(business.city) && plain(hit.address).includes(plain(business.city));
}

/** The point of a Google listing: its own pin, else its address geocoded. */
export async function listingPoint(hit: PlaceHit, city: string): Promise<Located | null> {
  if (hit.lat === undefined || hit.lng === undefined) return exactAddress(hit.address, city, 'GOOGLE_MAPS', hit.title);
  const point: GeoPoint = { lat: hit.lat, lng: hit.lng };
  return locatedFrom({ point, precision: 'EXACT', address: hit.address, city, district: '', state: '', postal_code: '' }, 'GOOGLE_MAPS', hit.title);
}

async function fromGoogleMaps(profile: StrategicProfile, identity: PublicIdentity): Promise<Located | null> {
  const { name, city, area } = profile.entity;
  const hits = await cachedPlaces([name, area, city].filter(Boolean).join(' '));
  const hit = hits.find((row) => isSameListing(row, identity, { name, city, isPlace: profile.type !== 'HOST' }));
  return hit ? listingPoint(hit, city) : null;
}

/** The business's own website pages and Instagram bio, as text. */
async function ownPages(profile: StrategicProfile, identity: PublicIdentity): Promise<PageText[]> {
  const pages: PageText[] = [];
  const site = websiteKey(identity.website).split('/')[0];
  if (site) pages.push(...webPages(await cachedWeb(`site:${site} ${profile.entity.name} address contact`)).filter((page) => websiteKey(page.url).split('/')[0] === site));
  const instagram = identity.instagram ? await (await discoveryReader())?.read(identity.instagram) : null;
  if (instagram) {
    pages.push({ kind: 'INSTAGRAM', url: `https://www.instagram.com/${instagram.username}/`, title: `${profile.entity.name} ${instagram.name}`, text: instagram.bio });
  }
  return pages;
}

async function fromOwnPages(profile: StrategicProfile, identity: PublicIdentity, detail: string): Promise<{ located: Located | null; note: string }> {
  const pages = await ownPages(profile, identity);
  const { name, city } = profile.entity;
  const read = await readPages({ name, city, type: profile.type }, pages, detail);
  await recordFacts(String(profile.entity._id), null, read);
  const addresses = read.facts.filter((fact) => fact.field === 'address');
  // The website is asked before Instagram.
  const ordered: ProvenFact[] = [...addresses.filter((fact) => fact.source.kind === 'WEB'), ...addresses.filter((fact) => fact.source.kind === 'INSTAGRAM')];
  for (const fact of ordered) {
    const located = await exactAddress(fact.value, city, fact.source.kind === 'WEB' ? 'WEBSITE' : 'INSTAGRAM', fact.source.title);
    if (located) return { located, note: '' };
  }
  return { located: null, note: read.note };
}

async function fromLocality(entity: StrategicEntityDoc): Promise<Located | null> {
  const place = await leadPlace({ city: entity.city, area: entity.area }, placeResolver());
  if (place?.precision !== 'AREA') return null;
  return {
    point: place.point,
    place: {
      address: [entity.area, entity.city].filter(Boolean).join(', '),
      district: '',
      state: '',
      postal_code: '',
      precision: 'AREA',
      source: 'LOCALITY',
      centre_kind: 'APPROXIMATE',
      label: entity.area,
      verified_at: new Date(),
    },
  };
}

type Attempt = () => Promise<Located | null>;

const exactOnly = (located: Located | null) => (located?.place.precision === 'EXACT' ? located : null);

export interface LocationAnswer {
  entity: StrategicEntityDoc;
  located: Located | null;
  /** Sources that could not be asked, for the job's notes. */
  notes: string[];
}

async function tryAll(attempts: readonly Attempt[], notes: string[]): Promise<Located | null> {
  for (const attempt of attempts) {
    try {
      const located = await attempt();
      if (located) return located;
    } catch (error) {
      // One source refusing (no key, quota spent) leaves the next ones to answer.
      notes.push((error as Error).message.slice(0, 300));
    }
  }
  return null;
}

const storedPlace = (entity: StrategicEntityDoc): Located | null => {
  const [lng, lat] = entity.geo?.coordinates ?? [];
  return entity.place && typeof lat === 'number' && typeof lng === 'number' ? { point: { lat, lng }, place: entity.place } : null;
};

/** Resolve (and store) where an entity is. A recent answer is reused unless `refresh`. */
export async function resolveLocation(entity: StrategicEntityDoc, options: { refresh?: boolean; detail: string }): Promise<LocationAnswer> {
  const known = storedPlace(entity);
  const fresh = entity.located_at && Date.now() - entity.located_at.getTime() < FRESH_MS;
  if (known && fresh && !options.refresh) return { entity, located: known, notes: [] };

  const profile = await loadProfile(entity);
  const { partner, lead, history } = profile;
  const identity = identityOf(profile);
  const notes: string[] = [];
  const now = new Date();
  const located = await tryAll(
    [
      async () => (partner?.point ? partnerPlace(partner, undefined, now) : null),
      async () => (partner ? exactAddress(partner.address, partner.city, 'PARTNER_ADDRESS', partner.name) : null),
      async () => (lead ? exactOnly(leadLocated(lead, now)) : null),
      async () => (lead && typeof lead.full_address === 'string' ? exactAddress(lead.full_address, entity.city, 'CRM_ADDRESS', entity.name) : null),
      () => fromGoogleMaps(profile, identity),
      async () => {
        const answer = await fromOwnPages(profile, identity, options.detail);
        if (answer.note) notes.push(answer.note);
        return answer.located;
      },
      async () => (partner ? partnerPlace(partner, history ?? undefined, now) : null),
      () => fromLocality(entity),
    ],
    notes
  );
  // A source that failed today must not trade a known building for its locality.
  const answer = exactOnly(located) ?? exactOnly(known) ?? located ?? known;
  await StrategicEntityModel.updateOne({ _id: entity._id }, { $set: { located_at: now, ...(answer ? locatedSet(answer) : {}) } });
  return { entity: await entityById(String(entity._id)), located: answer, notes };
}
