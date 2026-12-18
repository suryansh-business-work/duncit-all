jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn().mockResolvedValue('serper-key') }));

import { searchPlaces } from '../../igLead.serper';

/** A Google Maps listing keeps Google's own pin, and only when the whole pin came. */

let fetchSpy: jest.SpyInstance;
const answer = (places: unknown) =>
  fetchSpy.mockResolvedValue(new Response(JSON.stringify({ places }), { status: 200, headers: { 'content-type': 'application/json' } }));

beforeEach(() => {
  fetchSpy = jest.spyOn(globalThis, 'fetch');
});
afterEach(() => fetchSpy.mockRestore());

describe('searchPlaces', () => {
  it('reads a listing with its pin', async () => {
    answer([
      {
        title: 'Clay Barn',
        address: 'Gomti Nagar',
        phoneNumber: '98111 00001',
        website: 'https://claybarn.in',
        category: 'Studio',
        rating: 4.5,
        ratingCount: 12,
        cid: '77',
        latitude: 26.85,
        longitude: 81,
      },
    ]);
    expect(await searchPlaces('clay barn lucknow')).toEqual([
      {
        title: 'Clay Barn',
        address: 'Gomti Nagar',
        phone: '98111 00001',
        website: 'https://claybarn.in',
        category: 'Studio',
        rating: 4.5,
        rating_count: 12,
        maps_url: 'https://www.google.com/maps?cid=77',
        lat: 26.85,
        lng: 81,
      },
    ]);
  });

  it.each([
    ['no pin', {}],
    ['half a pin', { latitude: 26.85 }],
    ['the other half', { longitude: 81 }],
    ['a pin written as words', { latitude: '26.85', longitude: '81' }],
  ])('gives a listing with %s no coordinates at all', async (_case, pin) => {
    answer([{ title: 'Clay Barn', ...pin }]);
    const [hit] = await searchPlaces('clay barn');
    expect(hit.title).toBe('Clay Barn');
    expect(hit).not.toHaveProperty('lat');
    expect(hit).not.toHaveProperty('lng');
  });
});
