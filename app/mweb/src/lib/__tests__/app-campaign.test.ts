/**
 * Telling an app campaign what somebody did with it.
 *
 * Two promises matter. What belongs to no campaign is reported to nobody — that
 * is every notification, popup and status made the old way. And a report never
 * gets in the way of what the member was doing, so it cannot reject.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';

const apolloMock = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock('../../apollo', () => ({ apolloClient: apolloMock }));

import { CLICKS_CACHE, RECORD_APP_CAMPAIGN_EVENT, reportAppCampaign, reportKeptClicks } from '../app-campaign';

const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);

beforeEach(() => {
  warn.mockClear();
  apolloMock.mutate.mockReset().mockResolvedValue({ data: { recordAppCampaignEvent: true } });
});
afterEach(() => vi.unstubAllGlobals());

const reported = () => apolloMock.mutate.mock.calls.map(([options]) => options.variables.input);

describe('reportAppCampaign', () => {
  it('tells the campaign what was done, and with which link', async () => {
    expect(await reportAppCampaign({ channel: 'POPUP', campaignId: 'c1', kind: 'CLICKED', url: '/earn' })).toBe(true);
    expect(apolloMock.mutate).toHaveBeenCalledWith({
      mutation: RECORD_APP_CAMPAIGN_EVENT,
      variables: { input: { channel: 'POPUP', campaign_id: 'c1', kind: 'CLICKED', url: '/earn' } },
    });
  });

  it('says no link when there was none', async () => {
    await reportAppCampaign({ channel: 'STATUS', campaignId: 'c1', kind: 'VIEWED' });
    expect(reported()).toEqual([{ channel: 'STATUS', campaign_id: 'c1', kind: 'VIEWED', url: null }]);
  });

  it.each([undefined, null, ''])('reports nothing for what belongs to no campaign (%s)', async (campaignId) => {
    expect(await reportAppCampaign({ channel: 'NOTIFICATION', campaignId, kind: 'CLICKED', url: '/earn' })).toBe(false);
    expect(apolloMock.mutate).not.toHaveBeenCalled();
  });

  it('answers that it was not told instead of failing, and leaves a trace', async () => {
    const error = new Error('offline');
    apolloMock.mutate.mockRejectedValueOnce(error);
    expect(await reportAppCampaign({ channel: 'POPUP', campaignId: 'c1', kind: 'VIEWED' })).toBe(false);
    expect(warn).toHaveBeenCalledWith('app-campaign', 'report', { error, campaign_id: 'c1', kind: 'VIEWED' });
  });
});

describe('reportKeptClicks', () => {
  const keep = (...urls: string[]) => {
    const kept = urls.map((url) => ({ url }));
    const cache = { keys: vi.fn().mockResolvedValue(kept), delete: vi.fn().mockResolvedValue(true) };
    const open = vi.fn().mockResolvedValue(cache);
    vi.stubGlobal('caches', { open });
    return { cache, open, kept };
  };

  it('tells each campaign whose link left the app, and forgets it', async () => {
    const { cache, open, kept } = keep('https://m.duncit.test/?dcn=c1', 'https://m.duncit.test/?dcn=c%202');
    await reportKeptClicks();
    expect(open).toHaveBeenCalledWith(CLICKS_CACHE);
    expect(reported()).toEqual([
      { channel: 'NOTIFICATION', campaign_id: 'c1', kind: 'CLICKED', url: null },
      { channel: 'NOTIFICATION', campaign_id: 'c 2', kind: 'CLICKED', url: null },
    ]);
    expect(cache.delete.mock.calls).toEqual([[kept[0]], [kept[1]]]);
  });

  it('keeps one that could not be told for the next time', async () => {
    const { cache, kept } = keep('https://m.duncit.test/?dcn=c1', 'https://m.duncit.test/?dcn=c2');
    apolloMock.mutate.mockRejectedValueOnce(new Error('offline'));
    await reportKeptClicks();
    expect(cache.delete.mock.calls).toEqual([[kept[1]]]);
  });

  it('has nothing to do where nothing can be kept', async () => {
    await reportKeptClicks();
    expect(apolloMock.mutate).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('goes on when what was kept cannot be read, and leaves a trace', async () => {
    const error = new Error('blocked');
    vi.stubGlobal('caches', { open: vi.fn().mockRejectedValue(error) });
    await expect(reportKeptClicks()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('app-campaign', 'keptClicks', { error });
  });
});
