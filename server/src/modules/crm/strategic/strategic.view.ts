import { pointOf } from './strategic.entities';
import type { StoredCompatibility, StrategicEntityDoc, StrategicEvent, StrategicRoute } from './strategic.model';
import { capacityOf, completedEvents, crmStatusOf, eventsProven, hasContact, leadUrlOf, partnerUrlOf, pricingOf, strategicUrlOf, type StrategicProfile } from './strategic.profile';

/** Strategic records as the API returns them: ids as text, dates as ISO, links instead of references. */

const iso = (value: Date | null | undefined) => value?.toISOString() ?? null;
const EVENTS_SHOWN = 10;

/** Directions to a located record on Google Maps. */
const directionsUrl = (entity: StrategicEntityDoc): string | null => {
  const point = pointOf(entity);
  return point ? `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}` : null;
};

export function entityView(entity: StrategicEntityDoc, jobId: string | null = null) {
  const point = pointOf(entity);
  const { place } = entity;
  return {
    id: String(entity._id),
    entity_type: entity.entity_type,
    name: entity.name,
    category: entity.category,
    topics: [...entity.topics],
    city: entity.city,
    area: entity.area,
    address: place?.address ?? '',
    district: place?.district ?? '',
    state: place?.state ?? '',
    postal_code: place?.postal_code ?? '',
    lat: point?.lat ?? null,
    lng: point?.lng ?? null,
    location_precision: place?.precision ?? null,
    location_source: place?.source ?? null,
    centre_kind: place?.centre_kind ?? null,
    location_label: place?.label ?? '',
    location_verified_at: iso(place?.verified_at),
    directions_url: directionsUrl(entity),
    onboarding_status: entity.onboarding_status,
    crm_status: crmStatusOf(entity, jobId),
    partner_id: entity.partner_id ?? null,
    partner_url: partnerUrlOf(entity),
    crm_lead_id: entity.lead_id ?? null,
    crm_url: leadUrlOf(entity),
    onboarding_url: strategicUrlOf(entity),
    identity_pending: entity.identity_pending,
    identity_note: entity.identity_note,
    quality_score: entity.quality_score ?? null,
    qualification: entity.qualification,
    research_status: entity.research_status,
    last_researched_at: iso(entity.last_researched_at),
    last_job_id: entity.last_job_id ?? null,
    connections: entity.connections,
  };
}

const eventView = (event: StrategicEvent) => ({
  title: event.title,
  date: iso(event.date),
  place: event.place,
  price: event.price ?? null,
  state: event.state,
  source_url: event.source_url,
  quote: event.quote,
});

/** Pods Duncit itself saw completed, then the events public pages prove. */
function eventsOf(profile: StrategicProfile) {
  const held = (profile.history?.recent ?? []).map((event) => ({
    title: event.title,
    date: iso(event.date),
    place: event.venue_name,
    price: event.price,
    state: 'COMPLETED' as const,
    source_url: '',
    quote: '',
  }));
  return [...held, ...eventsProven(profile).map(eventView)].slice(0, EVENTS_SHOWN);
}

const memberCount = (profile: StrategicProfile): number | null => {
  const onLead = profile.lead?.member_count;
  return profile.entity.facts?.member_count ?? (typeof onLead === 'number' ? onLead : null);
};

export function detailsView(profile: StrategicProfile) {
  return {
    past_events: completedEvents(profile),
    events: eventsOf(profile),
    pricing: pricingOf(profile),
    capacity: capacityOf(profile),
    member_count: memberCount(profile),
    booking_links: [...(profile.entity.facts?.booking_links ?? [])],
    has_contact: hasContact(profile),
  };
}

export const routeView = (route: StrategicRoute | null | undefined) => (route ? { distance_km: route.distance_km, minutes: route.minutes, at: route.at.toISOString() } : null);

export function compatibilityView(stored: StoredCompatibility | null) {
  if (!stored) return null;
  return {
    score: stored.score,
    breakdown: stored.breakdown.map(({ factor, points, max, reason, detail, verified }) => ({ factor, points, max, reason, detail, verified })),
    rules_version: stored.rules_version,
    weights_version: stored.weights_version,
    calculated_at: stored.calculated_at.toISOString(),
  };
}
