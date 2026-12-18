jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => {
  const actual = jest.requireActual('@modules/crm/marketing/igLeads/igLead.serper');
  return { ...actual, searchPlaces: jest.fn(), searchProfiles: jest.fn(), searchWeb: jest.fn() };
});
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { searchPlaces, searchProfiles, searchWeb } from '@modules/crm/marketing/igLeads/igLead.serper';
import { StrategicSearchCacheModel } from '../../strategic.model';
import { cachedAddress, cachedPlaces, cachedProfiles, cachedWeb } from '../../strategic.reader';
import { CENTRE, geocodeAnswer, jsonResponse, listing } from '../fixtures.lower';

/** Search answers are kept for a day, so two researches around one street spend one search. */

const env = getRuntimeEnvValue as jest.Mock;
const places = searchPlaces as jest.Mock;
let fetchSpy: jest.SpyInstance;

beforeEach(() => {
  env.mockResolvedValue('maps-key');
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('unexpected network call')));
});
afterEach(() => fetchSpy.mockRestore());

it('asks Google once for the same words, however they are typed', async () => {
  places.mockResolvedValue([listing('Clay Barn', CENTRE)]);
  const first = await cachedPlaces('Clay Barn Lucknow');
  expect(await cachedPlaces('  clay barn LUCKNOW ')).toEqual(first);
  expect(places).toHaveBeenCalledTimes(1);
  await cachedPlaces('Loft Lucknow');
  expect(places).toHaveBeenCalledTimes(2);
});

it('the same words in another kind of search are another search', async () => {
  places.mockResolvedValue([]);
  (searchProfiles as jest.Mock).mockResolvedValue([{ username: 'claywork', snippet: 'Clay' }]);
  (searchWeb as jest.Mock).mockResolvedValue([{ link: 'https://claybarn.in/', title: 'Clay Barn', snippet: 'Studio' }]);
  expect(await cachedPlaces('clay')).toEqual([]);
  expect(await cachedProfiles('clay')).toEqual([{ username: 'claywork', snippet: 'Clay' }]);
  expect(await cachedWeb('clay')).toEqual([{ link: 'https://claybarn.in/', title: 'Clay Barn', snippet: 'Studio' }]);
  expect(await StrategicSearchCacheModel.countDocuments({})).toBe(3);
});

it('keeps an empty answer: nothing found is an answer', async () => {
  places.mockResolvedValue([]);
  await cachedPlaces('Nowhere');
  await cachedPlaces('Nowhere');
  expect(places).toHaveBeenCalledTimes(1);
});

it('a search that fails is reported and never kept', async () => {
  places.mockRejectedValueOnce(new Error('Serper quota exhausted')).mockResolvedValueOnce([]);
  await expect(cachedPlaces('Clay')).rejects.toThrow('Serper quota exhausted');
  expect(await StrategicSearchCacheModel.countDocuments({})).toBe(0);
  expect(await cachedPlaces('Clay')).toEqual([]);
});

it('an address Google could not answer is asked again once it can', async () => {
  env.mockResolvedValueOnce('');
  expect(await cachedAddress('12 Vibhuti Khand')).toBeNull();
  fetchSpy.mockResolvedValueOnce(jsonResponse(geocodeAnswer(CENTRE)));
  expect(await cachedAddress('12 Vibhuti Khand')).toMatchObject({ point: CENTRE, precision: 'EXACT' });
  expect(await cachedAddress('12 Vibhuti Khand')).toMatchObject({ point: CENTRE });
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});

it('two searches for the same words at once keep one answer', async () => {
  places.mockResolvedValue([listing('Clay Barn', CENTRE)]);
  await Promise.all(Array.from({ length: 8 }, () => cachedPlaces('Clay Barn')));
  expect(await StrategicSearchCacheModel.countDocuments({})).toBe(1);
});
