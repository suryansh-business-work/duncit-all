jest.mock('@modules/platform/portalMode/portalMode.links', () => {
  const actual = jest.requireActual('@modules/platform/portalMode/portalMode.links');
  return { ...actual, consoleUrl: jest.fn(actual.consoleUrl) };
});

import type { LeadCandidateDoc } from '@modules/crm/leadResearch/leadResearch.model';
import type { StoredLead } from '@modules/crm/leadQuality/leadQuality.lead';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import type { StrategicType } from '../../strategic.constants';
import type { StrategicEntityDoc } from '../../strategic.model';
import type { PartnerHistory, PartnerRecord } from '../../strategic.partners';
import {
  capacityOf,
  completedEvents,
  crmStatusOf,
  eventsProven,
  hasContact,
  identityOf,
  largestAmount,
  leadUrlOf,
  partnerUrlOf,
  pricingOf,
  sideOf,
  strategicUrlOf,
  type StrategicProfile,
} from '../../strategic.profile';
import { entityDoc, FACTS } from '../fixtures.lower';

/** One picture of a host, venue or community from wherever it lives, and what scoring reads from it. */

const event = (state: 'COMPLETED' | 'UPCOMING' | 'UNCONFIRMED') => ({
  title: `${state} show`,
  date: null,
  place: '',
  price: null,
  state,
  source_url: '',
  quote: '',
});

const partner = (over: Partial<PartnerRecord> = {}): PartnerRecord => ({
  id: 'p1',
  name: 'Clay Barn',
  status: 'ONBOARDED',
  user_ids: ['u1'],
  super_category_id: null,
  category_ids: [],
  main_category_ids: [],
  sub_category_ids: [],
  category_names: [],
  city: '',
  area: '',
  point: null,
  address: '',
  state: '',
  postal_code: '',
  capacity: null,
  session_cost: null,
  price_per_person: null,
  amenities: [],
  venue_type: '',
  website: '',
  updated_at: new Date('2026-12-01T00:00:00Z'),
  ...over,
});
const history = (over: Partial<PartnerHistory> = {}): PartnerHistory => ({
  completed: 4,
  avg_ticket_price: 450,
  largest_audience: 22,
  recent: [],
  top_venue: null,
  ...over,
});
const lead = (over: Record<string, unknown> = {}): StoredLead => ({ _id: 'l1', ...over });
const candidate = (over: Record<string, unknown> = {}) =>
  ({ _id: 'c1', phones: [], emails: [], website: '', instagram_handle: '', ...over }) as unknown as LeadCandidateDoc;

const profile = (type: StrategicType, over: Partial<StrategicProfile> = {}, entity: Partial<StrategicEntityDoc> = {}): StrategicProfile => ({
  entity: entityDoc(type, entity),
  type,
  partner: null,
  history: null,
  lead: null,
  candidate: null,
  ...over,
});

describe('largestAmount', () => {
  it.each([
    ['5,000 - 10k', 10000],
    ['₹1.5K', 1500],
    ['about 800', 800],
    ['0', null],
    ['not decided', null],
    ['', null],
    [undefined, null],
    [5000, null],
  ])('%p is %p', (typed, amount) => {
    expect(largestAmount(typed)).toBe(amount);
  });
});

describe('identityOf', () => {
  it('reads a lead from the CRM, even when the candidate it came from says otherwise', () => {
    const stored = lead({
      contacts: [{ mobile_number: '9811100002', email: 'HI@Barn.in' }],
      website: 'https://barn.in',
      instagram_link: 'https://instagram.com/barn/',
    });
    expect(identityOf(profile('VENUE', { lead: stored, candidate: candidate({ phones: ['1'] }) }))).toEqual({
      phones: ['9811100002'],
      emails: ['hi@barn.in'],
      website: 'https://barn.in',
      instagram: 'barn',
    });
  });

  it('reads a candidate, and knows nothing about an entity with neither', () => {
    const found = candidate({ phones: ['9811100003'], emails: ['a@b.in'], website: 'https://b.in', instagram_handle: 'b' });
    expect(identityOf(profile('VENUE', { candidate: found }))).toEqual({ phones: ['9811100003'], emails: ['a@b.in'], website: 'https://b.in', instagram: 'b' });
    expect(identityOf(profile('VENUE'))).toEqual({ phones: [], emails: [], website: '', instagram: '' });
  });
});

describe('events', () => {
  it('counts completed pods and events a page says happened, never upcoming or unconfirmed ones', () => {
    const facts = { ...FACTS, events: [event('COMPLETED'), event('UPCOMING'), event('UNCONFIRMED')] };
    expect(completedEvents(profile('HOST', { history: history() }, { facts }))).toBe(5);
    expect(completedEvents(profile('HOST', {}, { facts }))).toBe(1);
    expect(eventsProven(profile('HOST', {}, { facts: null }))).toEqual([]);
  });
});

describe('pricingOf', () => {
  it("a partner's own price wins over the CRM's, and the CRM's over the web's", () => {
    const facts = { ...FACTS, hourly_charge: 900, per_person_price: 100, minimum_spend: 4000, avg_ticket_price: 250 };
    const crm = lead({ expected_charges: 2000, pricing_models: ['Hourly'], budget_range: '5k - 10k' });
    const own = partner({ session_cost: 3000, price_per_person: 300 });
    expect(pricingOf(profile('VENUE', { partner: own, lead: crm, history: history() }, { facts }))).toEqual({
      ticket_price: 450,
      per_person_price: 300,
      session_cost: 3000,
      hourly_charge: 900,
      minimum_spend: 4000,
      budget_max: 10000,
    });
    expect(pricingOf(profile('VENUE', { lead: crm }, { facts }))).toMatchObject({ session_cost: 2000, per_person_price: 100, ticket_price: 250 });
    expect(pricingOf(profile('VENUE', {}, { facts }))).toMatchObject({ session_cost: 900, budget_max: null });
    expect(pricingOf(profile('VENUE', {}, { facts: { ...facts, hourly_charge: 0 } })).session_cost).toBe(4000);
  });

  it("reads a lead's charge by what it is charged for, and leaves an unexplained one out", () => {
    const of = (pricing_models: unknown) => pricingOf(profile('VENUE', { lead: lead({ expected_charges: 700, pricing_models }) }, { facts: null }));
    expect(of(['Per Head'])).toMatchObject({ per_person_price: 700, session_cost: null });
    expect(of(['Per Head', 'Full Day'])).toMatchObject({ per_person_price: null, session_cost: 700 });
    expect(of(['Revenue Share'])).toMatchObject({ per_person_price: null, session_cost: null });
    expect(of(undefined)).toMatchObject({ per_person_price: null, session_cost: null });
  });
});

describe('capacityOf', () => {
  it('a venue has seats: its own count, then the CRM, then the web', () => {
    const facts = { ...FACTS, capacity_min: 5, capacity_max: 25 };
    const crm = lead({ capacity_min: 10, capacity_max: 60 });
    expect(capacityOf(profile('VENUE', { partner: partner({ capacity: 80 }), lead: crm }, { facts }))).toEqual({ min: 10, max: 80 });
    expect(capacityOf(profile('VENUE', { lead: crm }, { facts }))).toEqual({ min: 10, max: 60 });
    expect(capacityOf(profile('VENUE', {}, { facts }))).toEqual({ min: 5, max: 25 });
    expect(capacityOf(profile('VENUE', {}, { facts: null }))).toEqual({ min: null, max: null });
  });

  it('a host or community brings a crowd: its largest pod, then what the CRM says', () => {
    expect(capacityOf(profile('HOST', { history: history(), lead: lead({ past_attendees: 90 }) }))).toEqual({ min: null, max: 22 });
    expect(capacityOf(profile('HOST', { lead: lead({ past_attendees: 90, expected_audience_size: '20-50' }) }))).toEqual({ min: null, max: 90 });
    expect(capacityOf(profile('COMMUNITY', { lead: lead({ expected_audience_size: '20-50' }) }))).toEqual({ min: null, max: 50 });
  });
});

describe('hasContact', () => {
  it('needs a phone or an email, which every partner gave at onboarding', () => {
    expect(hasContact(profile('HOST', { partner: partner() }))).toBe(true);
    expect(hasContact(profile('HOST', { candidate: candidate({ phones: ['9811100003'] }) }))).toBe(true);
    expect(hasContact(profile('HOST', { candidate: candidate({ emails: ['a@b.in'] }) }))).toBe(true);
    expect(hasContact(profile('HOST', { candidate: candidate({ website: 'https://b.in' }) }))).toBe(false);
  });
});

describe('sideOf', () => {
  it('a venue is read for what it costs, never for a budget', () => {
    const venue = profile(
      'VENUE',
      { partner: partner({ session_cost: 3000, price_per_person: 300, capacity: 40 }), lead: lead({ budget_range: '9k' }) },
      { onboarding_status: 'ONBOARDED', topics: ['pottery'], category_ids: ['c1'], super_category_id: 's1' }
    );
    expect(sideOf(venue)).toEqual({
      type: 'VENUE',
      super_category_id: 's1',
      category_ids: ['c1'],
      topics: ['pottery'],
      completed_events: 0,
      precision: 'EXACT',
      price_per_person: 300,
      session_cost: 3000,
      budget_max: null,
      size_min: null,
      size_max: 40,
      has_contact: true,
      has_booking: true,
    });
  });

  it('a host is read for its ticket and budget, never for a session cost', () => {
    const facts = { ...FACTS, hourly_charge: 500, booking_links: ['https://book.in/clay'] };
    const host = profile('HOST', { history: history(), lead: lead({ budget_range: '9k' }) }, { facts });
    expect(sideOf(host)).toMatchObject({
      price_per_person: 450,
      session_cost: null,
      budget_max: 9000,
      completed_events: 4,
      size_max: 22,
      has_booking: true,
      has_contact: false,
    });
  });

  it('knows nothing of an entity with no place, category, facts or booking page', () => {
    const bare = profile('COMMUNITY', {}, { place: null, super_category_id: undefined, facts: null });
    expect(sideOf(bare)).toMatchObject({ precision: null, super_category_id: null, has_booking: false, price_per_person: null });
  });
});

describe('crmStatusOf', () => {
  it('is new only in the results of the research that added it', () => {
    const added = entityDoc('HOST', { lead_id: 'l1', added_job_id: 'job-1' });
    expect(crmStatusOf(added, 'job-1')).toBe('NEW');
    expect(crmStatusOf(added, 'job-2')).toBe('EXISTING');
    expect(crmStatusOf(added)).toBe('EXISTING');
    // A lead nobody's research added is not "new" to a caller that names no research.
    expect(crmStatusOf(entityDoc('HOST', { lead_id: 'l1' }))).toBe('EXISTING');
  });

  it('puts a partner first and waits on everybody else', () => {
    expect(crmStatusOf(entityDoc('HOST', { lead_id: 'l1', onboarding_status: 'IN_PROGRESS' }), 'job-1')).toBe('ONBOARDED');
    expect(crmStatusOf(entityDoc('HOST'))).toBe('PENDING');
  });
});

describe('links', () => {
  it("opens the partner's page in the console that owns it", () => {
    const of = (type: StrategicType) => partnerUrlOf(entityDoc(type, { partner_id: 'p1' }));
    expect([of('HOST'), of('VENUE'), of('COMMUNITY')]).toEqual([
      'https://onboarding.duncit.com/hosts/p1',
      'https://onboarding.duncit.com/venues/p1',
      'https://clubs.duncit.com/clubs/p1',
    ]);
    expect(partnerUrlOf(entityDoc('HOST'))).toBeNull();
  });

  it("opens the lead's page in the CRM", () => {
    expect(leadUrlOf(entityDoc('COMMUNITY', { lead_id: 'l1' }))).toBe('https://crm.duncit.com/community-leads/l1/view');
    expect(leadUrlOf(entityDoc('COMMUNITY'))).toBeNull();
  });

  it('opens the record as the anchor of Strategic Onboarding, with the anchor as a query', () => {
    const url = new URL(strategicUrlOf(entityDoc('VENUE', { _id: 'e1' })) ?? '');
    expect([url.origin, url.pathname, url.searchParams.get('anchor')]).toEqual(['https://onboarding.duncit.com', '/strategic-onboarding', 'e1']);
  });

  it('leaves the anchor link out when the onboarding console is not registered', () => {
    (consoleUrl as jest.Mock).mockReturnValueOnce(null);
    expect(strategicUrlOf(entityDoc('VENUE'))).toBeNull();
  });
});
