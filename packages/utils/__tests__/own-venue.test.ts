import { describe, expect, it } from 'vitest';
import {
  NO_DUNCIT_VENUE,
  OWN_VENUE_LIMITS,
  hostVenueAddress,
  hostVenueInput,
  isOwnVenuePod,
  newPlaceSessionToken,
  ownVenueDefaults,
  ownVenueIssues,
  ownVenueRowCopy,
  ownVenueRuleKeys,
  savedHostVenueStatusKey,
  savedHostVenueValues,
} from '../src/own-venue';

const filled = {
  ...ownVenueDefaults,
  venue_source: 'OWN' as const,
  own_venue_name: ' The Terrace Room ',
  own_venue_address: ' 14 Vipul Khand, Gomti Nagar ',
};

describe('isOwnVenuePod', () => {
  it('is an in-person pod that chose the host’s own venue', () => {
    expect(isOwnVenuePod({ pod_mode: 'PHYSICAL', venue_source: 'OWN' })).toBe(true);
    expect(isOwnVenuePod({ pod_mode: 'PHYSICAL', venue_source: 'DUNCIT' })).toBe(false);
    expect(isOwnVenuePod({ pod_mode: 'VIRTUAL', venue_source: 'OWN' })).toBe(false);
    expect(isOwnVenuePod({})).toBe(false);
  });

  it('starts on a Duncit venue, and switching away drops that booking', () => {
    expect(ownVenueDefaults.venue_source).toBe('DUNCIT');
    expect(NO_DUNCIT_VENUE).toMatchObject({ venue_id: '', venue_offer_model: '', no_of_spots: 0 });
  });
});

describe('ownVenueIssues', () => {
  const fields = (over: Partial<typeof filled>) => ownVenueIssues({ ...filled, ...over }).map((issue) => issue.field);

  it('passes a name and a typed address', () => {
    expect(ownVenueIssues(filled)).toEqual([]);
  });

  it('asks for a name and an address', () => {
    expect(ownVenueIssues(ownVenueDefaults)).toEqual([
      { field: 'own_venue_name', key: 'mweb.createPod.ownVenue.validation.name' },
      { field: 'own_venue_address', key: 'mweb.createPod.ownVenue.validation.address' },
    ]);
  });

  it('holds each field to the server’s bounds', () => {
    expect(fields({ own_venue_name: 'x'.repeat(OWN_VENUE_LIMITS.nameMax + 1) })).toEqual(['own_venue_name']);
    expect(fields({ own_venue_address: 'x'.repeat(OWN_VENUE_LIMITS.addressMax + 1) })).toEqual(['own_venue_address']);
    expect(fields({ own_venue_landmark: 'x'.repeat(OWN_VENUE_LIMITS.landmarkMax + 1) })).toEqual(['own_venue_landmark']);
    expect(fields({ own_venue_landmark: 'x'.repeat(OWN_VENUE_LIMITS.landmarkMax) })).toEqual([]);
  });

  it('needs no typed address for a picked Google place', () => {
    expect(fields({ own_venue_address: '', own_venue_place_id: 'ChIJ_terrace' })).toEqual([]);
  });
});

describe('hostVenueInput', () => {
  it('sends trimmed details, a null place id and the photo list', () => {
    const images = 'https://cdn.example.test/a.jpg\n\n https://cdn.example.test/b.jpg ';
    expect(hostVenueInput({ ...filled, own_venue_images: images })).toEqual({
      name: 'The Terrace Room',
      address: '14 Vipul Khand, Gomti Nagar',
      landmark: '',
      google_place_id: null,
      image_urls: ['https://cdn.example.test/a.jpg', 'https://cdn.example.test/b.jpg'],
    });
  });

  it('keeps the place id of a picked place', () => {
    expect(hostVenueInput({ ...filled, own_venue_place_id: 'ChIJ_terrace' }).google_place_id).toBe('ChIJ_terrace');
  });
});

describe('newPlaceSessionToken', () => {
  it('is new every time', () => {
    expect(newPlaceSessionToken()).not.toBe(newPlaceSessionToken());
  });
});

describe('saved venues', () => {
  const saved = {
    id: 'gp1',
    name: 'Chai Courtyard',
    address: '',
    landmark: 'By the mall',
    google_place_id: 'gp1',
    image_urls: ['https://img/a.jpg', 'https://img/b.jpg'],
    review_status: 'APPROVED' as const,
  };

  it('fills the five fields the server takes, with one photo URL per line', () => {
    expect(savedHostVenueValues(saved)).toEqual({
      own_venue_name: 'Chai Courtyard',
      own_venue_address: '',
      own_venue_landmark: 'By the mall',
      own_venue_place_id: 'gp1',
      own_venue_images: 'https://img/a.jpg\nhttps://img/b.jpg',
    });
    const typed = savedHostVenueValues({ ...saved, google_place_id: null, image_urls: [] });
    expect(typed.own_venue_place_id).toBe('');
    expect(typed.own_venue_images).toBe('');
  });

  it('says how Duncit answered the venue last time', () => {
    expect(savedHostVenueStatusKey('APPROVED')).toBe('mweb.createPod.ownVenue.saved.approved');
    expect(savedHostVenueStatusKey('PENDING')).toBe('mweb.createPod.ownVenue.saved.pending');
    expect(savedHostVenueStatusKey('REJECTED')).toBe('mweb.createPod.ownVenue.saved.rejected');
  });

  it('names the commission only when the rate is known', () => {
    expect(ownVenueRuleKeys(12).at(-1)).toBe('mweb.createPod.ownVenue.rules.money');
    expect(ownVenueRuleKeys(null).at(-1)).toBe('mweb.createPod.ownVenue.rules.noCharge');
    expect(ownVenueRuleKeys(undefined)).toHaveLength(4);
  });
});

describe('what a host’s pod list says about an external venue', () => {
  const t = (key: string, options?: { vars?: Record<string, string> }) =>
    options?.vars ? `${key}:${options.vars.reason}` : key;
  const pod = { host_venue: { name: 'Chai Courtyard' }, venue_approval_status: 'PENDING', venue_decline_reason: null };

  it('says nothing for a pod at a Duncit venue', () => {
    expect(ownVenueRowCopy({ venue_approval_status: 'DECLINED' }, t)).toBeNull();
  });

  it('says it is in review, with no reason', () => {
    expect(ownVenueRowCopy(pod, t)).toEqual({
      venueName: 'Chai Courtyard',
      status: 'mweb.hostVenue.statusPending',
      note: null,
      reason: null,
    });
  });

  it('gives a rejection its reason and what to do next', () => {
    const rejected = { ...pod, venue_approval_status: 'DECLINED' };
    expect(ownVenueRowCopy({ ...rejected, venue_decline_reason: 'No photos' }, t)).toEqual({
      venueName: 'Chai Courtyard',
      status: 'mweb.hostVenue.statusRejected',
      note: 'mweb.hostVenue.rejectedBody',
      reason: 'mweb.hostVenue.reason:No photos',
    });
    expect(ownVenueRowCopy(rejected, t)?.reason).toBeNull();
  });

  it('joins the typed address and the landmark', () => {
    expect(hostVenueAddress({ address: '7 Vibhuti Khand', landmark: 'By the mall' })).toBe('7 Vibhuti Khand, By the mall');
    expect(hostVenueAddress({ address: '', landmark: 'By the mall' })).toBe('By the mall');
  });
});
