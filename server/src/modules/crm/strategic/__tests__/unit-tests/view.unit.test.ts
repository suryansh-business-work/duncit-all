import { at, bareEntity, bareProfile, compatibility, geoOf, placeOf } from '../fixtures.upper';
import { compatibilityView, detailsView, entityView, routeView } from '../../strategic.view';
import type { StrategicProfile } from '../../strategic.profile';

const LEAD = '64b7f0c2a1e4c9d3f0a1e001';
const PARTNER = '64b7f0c2a1e4c9d3f0a1e002';

describe('entityView', () => {
  it('says a record with no place has none, rather than a zero', () => {
    expect(entityView(bareEntity())).toMatchObject({
      address: '',
      district: '',
      state: '',
      postal_code: '',
      lat: null,
      lng: null,
      location_precision: null,
      location_source: null,
      centre_kind: null,
      location_label: '',
      location_verified_at: null,
      directions_url: null,
      partner_id: null,
      partner_url: null,
      crm_lead_id: null,
      crm_url: null,
      quality_score: null,
      last_researched_at: null,
      last_job_id: null,
      crm_status: 'PENDING',
    });
  });

  it('gives a placed, linked record its address, directions and both pages', () => {
    const view = entityView(
      bareEntity({
        geo: geoOf(at(0)),
        place: placeOf(),
        partner_id: PARTNER,
        lead_id: LEAD,
        onboarding_status: 'ONBOARDED',
        quality_score: 72,
        last_job_id: 'job-1',
        last_researched_at: new Date('2026-12-03T00:00:00.000Z'),
      })
    );
    expect(view).toMatchObject({
      address: '12 100 Feet Road, Indiranagar, Bengaluru',
      district: 'Bengaluru Urban',
      state: 'Karnataka',
      postal_code: '560038',
      lat: 12.9716,
      lng: 77.6412,
      location_precision: 'EXACT',
      location_source: 'BUSINESS_COORDINATES',
      centre_kind: 'PERMANENT',
      location_label: 'The Barn',
      location_verified_at: '2026-12-01T00:00:00.000Z',
      directions_url: 'https://www.google.com/maps/dir/?api=1&destination=12.9716,77.6412',
      crm_status: 'ONBOARDED',
      quality_score: 72,
      last_job_id: 'job-1',
      last_researched_at: '2026-12-03T00:00:00.000Z',
    });
    expect(view.partner_url).toContain(`/venues/${PARTNER}`);
    expect(view.crm_url).toContain(LEAD);
  });

  it('links every record, onboarded or not, to its own map on the Onboarding portal', () => {
    const { onboarding_url } = entityView(bareEntity());
    expect(onboarding_url).not.toBeNull();
    const url = new URL(String(onboarding_url));
    expect(url.hostname).toMatch(/onboarding/);
    expect(url.pathname).toBe('/strategic-onboarding');
    expect(url.searchParams.get('anchor')).toBe('64b7f0c2a1e4c9d3f0a1c001');
  });

  it('calls a lead new only in the research that added it', () => {
    const lead = bareEntity({ lead_id: LEAD, added_job_id: 'job-1' });
    expect(entityView(lead, 'job-1').crm_status).toBe('NEW');
    expect(entityView(lead, 'job-2').crm_status).toBe('EXISTING');
    expect(entityView(lead).crm_status).toBe('EXISTING');
  });
});

describe('detailsView', () => {
  it('answers nothing known as empty lists and nulls', () => {
    expect(detailsView(bareProfile())).toMatchObject({ past_events: 0, events: [], member_count: null, booking_links: [], has_contact: false, capacity: { min: null, max: null } });
  });

  it("lists Duncit's own pods before what public pages say, ten at most", () => {
    const proven = { title: 'Open mic', date: null, place: 'The Barn', state: 'UNCONFIRMED', source_url: 'https://barn.in/', quote: 'Open mic at The Barn' };
    const pod = (title: string) => ({ title, date: new Date('2026-11-20T12:00:00.000Z'), venue_id: null, venue_name: 'The Barn', price: 500 });
    const profile = (pods: number) =>
      bareProfile({
        entity: bareEntity({ facts: { events: [proven], booking_links: ['https://barn.in/book'], member_count: 300 } }),
        history: { completed: pods, recent: Array.from({ length: pods }, (_, index) => pod(`Pod ${index + 1}`)) } as unknown as StrategicProfile['history'],
      });

    const few = detailsView(profile(1));
    expect(few.events).toEqual([
      { title: 'Pod 1', date: '2026-11-20T12:00:00.000Z', place: 'The Barn', price: 500, state: 'COMPLETED', source_url: '', quote: '' },
      { title: 'Open mic', date: null, place: 'The Barn', price: null, state: 'UNCONFIRMED', source_url: 'https://barn.in/', quote: 'Open mic at The Barn' },
    ]);
    expect(few).toMatchObject({ past_events: 1, member_count: 300, booking_links: ['https://barn.in/book'] });

    const many = detailsView(profile(10));
    expect(many.events).toHaveLength(10);
    expect(many.events.map((event) => event.title)).not.toContain('Open mic');
  });

  it("falls back to the CRM lead's member count when research found none", () => {
    const community = (member_count: unknown) =>
      bareProfile({ entity: bareEntity({ entity_type: 'COMMUNITY' }), lead: { _id: LEAD, community_name: 'Runners', member_count } as unknown as StrategicProfile['lead'] });
    expect(detailsView(community(120)).member_count).toBe(120);
    expect(detailsView(community(null)).member_count).toBeNull();
  });
});

describe('routeView and compatibilityView', () => {
  it('answer null for a route or a score that was never made', () => {
    expect(routeView(null)).toBeNull();
    expect(routeView(undefined)).toBeNull();
    expect(compatibilityView(null)).toBeNull();
  });

  it('carry the figures with when they were made', () => {
    expect(routeView({ distance_km: 2.4, minutes: 9, at: new Date('2026-12-04T00:00:00.000Z') })).toEqual({ distance_km: 2.4, minutes: 9, at: '2026-12-04T00:00:00.000Z' });
    expect(compatibilityView(compatibility(64))).toEqual({
      score: 64,
      breakdown: [{ factor: 'proximity', points: 10, max: 20, reason: 'DISTANCE_EXACT', detail: '1.0 km', verified: true }],
      rules_version: 1,
      weights_version: 1,
      calculated_at: '2026-12-02T00:00:00.000Z',
    });
  });
});
