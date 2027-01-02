/** Google Places and AI as an external venue's checks use them: asked live, failing safely. */
const env = jest.fn();
const http = jest.fn();
const consumed = jest.fn();
const prompt = jest.fn();
const chat = jest.fn();
const serper = jest.fn();
const web = jest.fn();

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: env }));
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: http }));
jest.mock('@modules/platform/rateLimit/rateLimit.store', () => ({ consume: consumed }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: prompt }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: chat }));
jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => ({ serperReady: serper, searchWeb: web }));

import {
  assertPlacesAllowance,
  findPlaceId,
  placePhotos,
  placesReady,
  readPlace,
  readPlaceOrNull,
  searchSuggestions,
} from '../../hostVenue.places';
import { scoreVenue } from '../../hostVenue.ai';

const answers = (body: unknown) => http.mockResolvedValueOnce({ ok: true, json: async () => body });
const venue = { name: 'Terrace <b>', address: '14 Vipul Khand', landmark: '', city: 'Lucknow' };

beforeEach(() => {
  jest.resetAllMocks();
  env.mockResolvedValue('maps-key');
});

describe('Google Places', () => {
  it('is ready only with a key, and says so without calling Google', async () => {
    await expect(placesReady()).resolves.toBe(true);
    env.mockResolvedValue('  ');
    await expect(placesReady()).resolves.toBe(false);
    await expect(readPlace('ChIJ1')).rejects.toThrow('Google search is not available');
    expect(http).not.toHaveBeenCalled();
  });

  it('holds one person to the limit', async () => {
    consumed.mockResolvedValueOnce({ exceeded: false });
    await expect(assertPlacesAllowance('u1', 'search', 2)).resolves.toBeUndefined();
    consumed.mockResolvedValueOnce({ exceeded: true });
    await expect(assertPlacesAllowance('u1', 'search', 2)).rejects.toThrow('Too many searches');
  });

  it('asks nothing for fewer than three characters', async () => {
    await expect(searchSuggestions(' ab ', 's1', null)).resolves.toEqual([]);
    expect(http).not.toHaveBeenCalled();
  });

  it('returns the suggestions that name a place, biased to the city', async () => {
    answers({
      suggestions: [
        { placePrediction: { placeId: 'p1', structuredFormat: { mainText: { text: 'Cafe' }, secondaryText: { text: 'Lucknow' } } } },
        { placePrediction: { placeId: 'p2' } },
        { queryPrediction: {} },
      ],
    });
    await expect(searchSuggestions('cafe', 's1', { lat: 26.8, lng: 80.9 })).resolves.toEqual([
      { place_id: 'p1', primary_text: 'Cafe', secondary_text: 'Lucknow' },
      { place_id: 'p2', primary_text: '', secondary_text: '' },
    ]);
    expect(JSON.parse(http.mock.calls[0][2].body).locationBias.circle.center).toEqual({ latitude: 26.8, longitude: 80.9 });
    answers({});
    await expect(searchSuggestions('cafe', 's1', null)).resolves.toEqual([]);
    expect(JSON.parse(http.mock.calls[1][2].body).locationBias).toBeUndefined();
  });

  it('reads a place as Google has it now, with at most six photo references', async () => {
    answers({
      id: 'p1',
      displayName: { text: 'Cafe' },
      formattedAddress: '1 Road',
      googleMapsUri: 'https://maps.test/p1',
      businessStatus: 'OPERATIONAL',
      photos: Array.from({ length: 8 }, (_, i) => ({ name: `places/p1/photos/${i}` })),
    });
    const place = await readPlace('p1', 'session 1');
    expect(place).toMatchObject({ place_id: 'p1', name: 'Cafe', address: '1 Road', is_business: true, business_status: 'OPERATIONAL' });
    expect(place.photo_refs).toHaveLength(6);
    expect(http.mock.calls[0][1]).toContain('places/p1?sessionToken=session%201');
    answers({ types: ['establishment'] });
    await expect(readPlace('p2')).resolves.toMatchObject({ place_id: 'p2', name: '', address: '', maps_url: null, is_business: true, photo_refs: [] });
    answers({});
    await expect(readPlace('p3')).resolves.toMatchObject({ is_business: false, business_status: null });
  });

  it('turns a refusal or a network failure into one plain answer', async () => {
    http.mockResolvedValueOnce({ ok: false, status: 403 });
    await expect(readPlace('p1')).rejects.toThrow('Google search is not available');
    http.mockRejectedValueOnce(new Error('timeout'));
    await expect(readPlaceOrNull('p1')).resolves.toBeNull();
  });

  it('finds the best match for a typed venue, or none', async () => {
    answers({ places: [{ id: 'p9' }] });
    await expect(findPlaceId('Cafe, Lucknow')).resolves.toBe('p9');
    answers({});
    await expect(findPlaceId('nowhere')).resolves.toBeNull();
  });

  it('gives each photo its author and leaves out one that fails', async () => {
    answers({ photoUri: 'https://photo.test/1' });
    http.mockRejectedValueOnce(new Error('gone'));
    answers({ photoUri: 'https://photo.test/3' });
    answers({});
    await expect(
      placePhotos([
        { name: 'a', authorAttributions: [{ displayName: 'R', uri: 'https://maps.test/r' }] },
        { name: 'b' },
        { name: 'c' },
        { name: 'd' },
      ])
    ).resolves.toEqual([
      { url: 'https://photo.test/1', author_name: 'R', author_url: 'https://maps.test/r' },
      { url: 'https://photo.test/3', author_name: '', author_url: null },
    ]);
  });
});

describe('scoreVenue', () => {
  beforeEach(() => {
    prompt.mockResolvedValue({ model: 'm', content: 'system words' });
    chat.mockResolvedValue({ ok: true, content: '{"confidence": 70, "reason": "Found"}' });
  });

  it('sends what the host typed, with the fence characters removed, and the web results', async () => {
    serper.mockResolvedValue(true);
    web.mockResolvedValue([{ title: 'Terrace', link: 'https://x.test', snippet: 'open <daily>' }]);
    await expect(scoreVenue(venue)).resolves.toEqual({ confidence: 70, summary: 'Found' });
    const user = chat.mock.calls[0][0].messages[1].content;
    expect(user).toContain('Name: Terrace  b');
    expect(user).toContain('- Terrace | https://x.test | open  daily');
  });

  it('scores without web results when search is unset or fails, and gives none when AI cannot', async () => {
    serper.mockResolvedValueOnce(false);
    await scoreVenue(venue);
    expect(chat.mock.calls[0][0].messages[1].content).toContain('<web_results>\nnone');
    serper.mockResolvedValueOnce(true);
    web.mockRejectedValueOnce(new Error('down'));
    chat.mockResolvedValueOnce({ ok: false });
    await expect(scoreVenue(venue)).resolves.toBeNull();
  });
});
