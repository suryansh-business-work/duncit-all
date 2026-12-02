jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));

import type { GatewayAnswer, WaClient } from '@modules/crm/whatsapp/whatsapp.client';
import { logs } from '@observability/log';
import { currentEngine, forgetEngine } from '../../openwa.engine';

/** Which engine the gateway runs, asked at most once a minute. */
const answer = (status: number, data: unknown): GatewayAnswer => ({ status, contentType: 'application/json', data, byteLength: 0, error: null });
const clientAnswering = (...answers: (GatewayAnswer | Error)[]) => {
  const call = jest.fn();
  for (const a of answers) {
    if (a instanceof Error) call.mockRejectedValueOnce(a);
    else call.mockResolvedValueOnce(a);
  }
  return { client: { call } as unknown as WaClient, call };
};

beforeEach(forgetEngine);

describe('currentEngine', () => {
  it('reads the engine the gateway names, from the engines route', async () => {
    const { client, call } = clientAnswering(answer(200, { engineType: 'baileys' }));
    expect(await currentEngine(client, 1_000)).toBe('baileys');
    expect(call).toHaveBeenCalledWith({ method: 'GET', path: '/infra/engines/current' });
  });

  it('asks again only after a minute', async () => {
    const { client, call } = clientAnswering(answer(200, { engineType: 'baileys' }), answer(200, { engineType: 'whatsapp-web.js' }));
    await currentEngine(client, 1_000);
    expect(await currentEngine(client, 60_999)).toBe('baileys');
    expect(await currentEngine(client, 61_000)).toBe('whatsapp-web.js');
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('is null when the gateway refuses, says nothing usable, or cannot be reached — and remembers that too', async () => {
    expect(await currentEngine(clientAnswering(answer(404, { engineType: 'baileys' })).client, 0)).toBeNull();
    forgetEngine();
    expect(await currentEngine(clientAnswering(answer(200, { engineType: 7 })).client, 0)).toBeNull();
    forgetEngine();
    expect(await currentEngine(clientAnswering(answer(200, null)).client, 0)).toBeNull();
    forgetEngine();
    const down = clientAnswering(new Error('fetch failed'));
    expect(await currentEngine(down.client, 0)).toBeNull();
    expect(logs.server.warn).toHaveBeenCalledWith('platform.openwa', 'currentEngine', { error: expect.any(Error) });
    expect(await currentEngine(down.client, 10)).toBeNull();
    expect(down.call).toHaveBeenCalledTimes(1);
  });
});
