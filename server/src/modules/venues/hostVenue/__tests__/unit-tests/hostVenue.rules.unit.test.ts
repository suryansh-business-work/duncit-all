/** The pure rules of an external venue: what may be stored, what a rejection must say, what AI answered. */
import { cleanHostVenue, hostVenueKey, HOST_VENUE_MAX_IMAGES } from '../../hostVenue.input';
import { cleanDecision } from '../../hostVenue.decision';
import { hostVenueRejectionText } from '../../hostVenue.notify';
import { parseScore } from '../../hostVenue.ai';
import { mapsUrlFor } from '../../hostVenue.places';

const base = { name: 'Terrace Room', address: '14 Vipul Khand, Gomti Nagar' };
const refusedField = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return (error as { extensions?: { field?: string } }).extensions?.field;
  }
  return 'accepted';
};

describe('cleanHostVenue', () => {
  it('trims what the host typed and keeps their own uploads', () => {
    expect(
      cleanHostVenue({ name: '  Terrace Room ', address: ` ${base.address} `, landmark: ' Library ', image_urls: [' https://ik.imagekit.io/duncit/a.jpg ', ''] })
    ).toEqual({ ...base, landmark: 'Library', google_place_id: null, image_urls: ['https://ik.imagekit.io/duncit/a.jpg'] });
  });

  it('needs an address only when no Google place was picked', () => {
    expect(cleanHostVenue({ name: 'Cafe', google_place_id: 'ChIJ_abc-1' }).address).toBe('');
    expect(refusedField(() => cleanHostVenue({ name: 'Cafe' }))).toBe('address');
  });

  it.each([
    ['name', { ...base, name: 'a' }],
    ['name', { ...base, name: 'x'.repeat(121) }],
    ['google_place_id', { ...base, google_place_id: 'bad id!' }],
    ['google_place_id', { ...base, google_place_id: 'x'.repeat(301) }],
    ['address', { ...base, address: 'x'.repeat(301) }],
    ['landmark', { ...base, landmark: 'x'.repeat(121) }],
    ['image_urls', { ...base, image_urls: Array.from({ length: HOST_VENUE_MAX_IMAGES + 1 }, (_, i) => `https://cdn.test/${i}.jpg`) }],
    ['image_urls', { ...base, image_urls: ['http://cdn.test/a.jpg'] }],
    ['image_urls', { ...base, image_urls: ['not a url'] }],
    ['image_urls', { ...base, image_urls: ['https://lh3.googleusercontent.com/p/abc'] }],
    ['image_urls', { ...base, image_urls: ['https://maps.gstatic.com/a.png'] }],
  ])('refuses a wrong %s', (field, input) => {
    expect(refusedField(() => cleanHostVenue(input))).toBe(field);
  });
});

describe('hostVenueKey', () => {
  it('groups by the Google place when one was picked', () => {
    expect(hostVenueKey({ google_place_id: 'ChIJ1', address: 'anything' })).toBe('place:ChIJ1');
  });

  it('ignores case, punctuation and spacing in a typed address', () => {
    const one = hostVenueKey({ google_place_id: null, address: '14, Vipul Khand  (Gomti Nagar)' });
    expect(one).toBe('address:14 vipul khand gomti nagar');
    expect(hostVenueKey({ google_place_id: null, address: '14 vipul khand gomti nagar.' })).toBe(one);
    expect(hostVenueKey({ google_place_id: null, address: '—' })).toBe('address:');
  });
});

describe('cleanDecision', () => {
  it('asks nothing of an approval', () => {
    expect(cleanDecision({ approve: true, reasons: ['OTHER'], reason: 'ignored' })).toEqual({ codes: [], note: '' });
  });

  it('takes a set reason with or without a description, in a fixed order, once each', () => {
    expect(cleanDecision({ approve: false, reasons: ['NOT_FOUND', 'NO_PHOTOS', 'NO_PHOTOS'] })).toEqual({
      codes: ['NO_PHOTOS', 'NOT_FOUND'],
      note: '',
    });
    expect(cleanDecision({ approve: false, reasons: ['NO_PHOTOS'], reason: '  add two  ' }).note).toBe('add two');
  });

  it.each([
    ['reasons', { approve: false }],
    ['reasons', { approve: false, reasons: ['NONSENSE'], reason: 'a long enough reason' }],
    ['reason', { approve: false, reasons: ['OTHER'] }],
    ['reason', { approve: false, reasons: ['OTHER', 'NO_PHOTOS'], reason: 'no' }],
    ['reason', { approve: false, reasons: ['NO_PHOTOS'], reason: 'x'.repeat(501) }],
  ])('refuses on the %s field', (field, input) => {
    expect(refusedField(() => cleanDecision(input))).toBe(field);
  });
});

describe('hostVenueRejectionText', () => {
  const t = (key: string) => `<${key}>`;

  it('puts each set reason before the reviewer’s words', () => {
    expect(hostVenueRejectionText(t, ['NO_PHOTOS', 'NOT_FOUND'], 'Send the hall')).toBe(
      '<email.hostVenue.reasons.NO_PHOTOS> <email.hostVenue.reasons.NOT_FOUND> Send the hall'
    );
  });

  it('says only the reviewer’s words for Other', () => {
    expect(hostVenueRejectionText(t, ['OTHER'], 'It is a private home')).toBe('It is a private home');
  });

  it('stays within what the pod can hold', () => {
    expect(hostVenueRejectionText(() => 'y'.repeat(600), ['NO_PHOTOS', 'NOT_FOUND'], '')).toHaveLength(1000);
  });
});

describe('parseScore', () => {
  it('reads the confidence and the reason out of the model’s answer', () => {
    expect(parseScore('Sure: {"confidence": 81.6, "reason": "Listed twice"} done')).toEqual({ confidence: 82, summary: 'Listed twice' });
    expect(parseScore('{"confidence": 0}')).toEqual({ confidence: 0, summary: '' });
  });

  it.each(['nothing here', '} {', '{not json}', '{"confidence": "high"}', '{"confidence": 101}', '{"confidence": -1}'])(
    'gives no score for %s',
    (content) => {
      expect(parseScore(content)).toBeNull();
    }
  );
});

describe('mapsUrlFor', () => {
  it('searches the host’s words and names the place when one was picked', () => {
    expect(mapsUrlFor({ name: 'Cafe', address: '1 Road', google_place_id: 'ChIJ1' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Cafe%2C%201%20Road&query_place_id=ChIJ1'
    );
    expect(mapsUrlFor({ name: 'Cafe' })).toBe('https://www.google.com/maps/search/?api=1&query=Cafe');
  });
});
