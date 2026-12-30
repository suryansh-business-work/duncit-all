import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchTranslations } from './api';

const rows = { data: { publicTranslations: [{ key: 'status.report.heading', value: 'समस्या बताएं' }] } };
const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
const sent = (fetchMock: ReturnType<typeof vi.fn>, call: number) =>
  JSON.parse(String((fetchMock.mock.calls[call][1] as RequestInit).body));

afterEach(() => vi.unstubAllGlobals());

describe('fetchTranslations', () => {
  it('asks only for the namespaces the page ships', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(rows));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchTranslations('hi-IN')).resolves.toEqual({ 'status.report.heading': 'समस्या बताएं' });
    expect(sent(fetchMock, 0).variables).toEqual({ locale: 'hi-IN', namespaces: ['captcha', 'status'] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Response]>([
    ['a 400', { ok: false, status: 400, json: async () => ({}) } as Response],
    ['an error', reply({ errors: [{ message: 'Unknown argument' }] })],
  ])('asks a server that answers %s to the narrowed query for all of it', async (_name, refusal) => {
    const fetchMock = vi.fn().mockResolvedValueOnce(refusal).mockResolvedValue(reply(rows));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchTranslations('hi-IN')).resolves.toEqual({ 'status.report.heading': 'समस्या बताएं' });
    expect(sent(fetchMock, 1).variables).toEqual({ locale: 'hi-IN' });
  });
});
