jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { routesFrom } from '../../strategic.routes';
import { CENTRE, jsonResponse, kmNorth } from '../fixtures.lower';

/** Travel times come from Google or not at all: a refusal is said, and never filled in with a straight line. */

const key = getRuntimeEnvValue as jest.Mock;
let fetchSpy: jest.SpyInstance;

beforeEach(() => {
  key.mockResolvedValue(' maps-key ');
  fetchSpy = jest.spyOn(globalThis, 'fetch');
});
afterEach(() => fetchSpy.mockRestore());

describe('routesFrom', () => {
  it('asks once for every destination and gives the legs back in their order', async () => {
    fetchSpy.mockResolvedValue(
      jsonResponse([
        { destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 2345, duration: '412s' },
        // Google leaves a zero out, so the first destination has no index.
        { condition: 'ROUTE_EXISTS', distanceMeters: 1000, duration: '20s' },
      ])
    );
    const answer = await routesFrom(CENTRE, [kmNorth(1), kmNorth(2)], 'WALK');
    expect(answer).toEqual({
      ok: true,
      legs: [
        { distance_km: 1, minutes: 1 },
        { distance_km: 2.35, minutes: 7 },
      ],
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix');
    expect(init.headers['X-Goog-Api-Key']).toBe('maps-key');
    const body = JSON.parse(init.body);
    expect(body.travelMode).toBe('WALK');
    expect(body.origins).toEqual([{ waypoint: { location: { latLng: { latitude: CENTRE.lat, longitude: CENTRE.lng } } } }]);
    expect(body.destinations).toHaveLength(2);
  });

  it('leaves a destination Google could not route, or answered without a time, empty', async () => {
    fetchSpy.mockResolvedValue(
      jsonResponse([
        { destinationIndex: 0, condition: 'ROUTE_NOT_FOUND', duration: '0s' },
        { destinationIndex: 1, condition: 'ROUTE_EXISTS' },
        { destinationIndex: 2, condition: 'ROUTE_EXISTS', duration: '60s' },
      ])
    );
    const answer = await routesFrom(CENTRE, [kmNorth(1), kmNorth(2), kmNorth(3), kmNorth(4)], 'DRIVE');
    expect(answer).toEqual({ ok: true, legs: [null, null, { distance_km: 0, minutes: 1 }, null] });
  });

  it('calls nobody when there is nowhere to go', async () => {
    expect(await routesFrom(CENTRE, [], 'DRIVE')).toEqual({ ok: true, legs: [] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('provider failure is reported: no key, an HTTP error and an unreachable Google each say why', async () => {
    key.mockResolvedValueOnce('');
    expect(await routesFrom(CENTRE, [kmNorth(1)], 'WALK')).toEqual({ ok: false, reason: 'The Google Maps key is not set in the Tech portal.' });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockResolvedValueOnce(jsonResponse({ error: 'denied' }, 403));
    expect(await routesFrom(CENTRE, [kmNorth(1)], 'WALK')).toEqual({ ok: false, reason: 'Google Routes answered HTTP 403.' });
    fetchSpy.mockRejectedValueOnce(new Error('aborted'));
    expect(await routesFrom(CENTRE, [kmNorth(1)], 'WALK')).toEqual({ ok: false, reason: 'Google Routes could not be reached.' });
  });
});
