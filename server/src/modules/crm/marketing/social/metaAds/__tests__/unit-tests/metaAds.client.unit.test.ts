import { outboundFetch } from '@utils/outboundFetch';
import { MAX_PAGES, adsGet, adsList } from '../../metaAds.client';
import { answerAsMeta } from '../fakeMeta';

jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

const fetch = outboundFetch as jest.MockedFunction<typeof outboundFetch>;
const config = { adAccountId: '42', token: 'secret-token', version: 'v26.0', dailyCap: 200 };
const asked = () => fetch.mock.calls.map((call) => new URL(String(call[1])));

it('reads with a GET that carries the token in the header and never in the address', async () => {
  answerAsMeta(fetch);
  await expect(adsGet(config, '/act_42', { fields: 'name' })).resolves.toEqual({ name: 'Duncit Ads', currency: 'INR' });
  const [, address, init] = fetch.mock.calls[0];
  expect(String(address)).toBe('https://graph.facebook.com/v26.0/act_42?fields=name');
  expect(String(address)).not.toContain('secret-token');
  expect(init).toEqual({ headers: { Authorization: 'Bearer secret-token' } });
});

it('follows Meta’s cursor page by page and stops where there is no next page', async () => {
  answerAsMeta(fetch, (url) => {
    const after = url.searchParams.get('after');
    if (!after) return { body: { data: [{ id: '1' }], paging: { cursors: { after: 'p2' }, next: 'https://graph.facebook.com/next?access_token=x' } } };
    // Meta returns a cursor on the last page too; without `next` it is not followed.
    return { body: { data: [{ id: '2' }], paging: { cursors: { after: 'p3' } } } };
  });
  await expect(adsList(config, '/act_42/campaigns', { fields: 'name' })).resolves.toEqual([{ id: '1' }, { id: '2' }]);
  expect(asked().map((url) => [url.searchParams.get('after'), url.searchParams.get('limit')])).toEqual([
    [null, '100'],
    ['p2', '100'],
  ]);
});

it('reads a page with no rows and a next page with no cursor as the end', async () => {
  answerAsMeta(fetch, () => ({ body: { paging: { next: 'more' } } }));
  await expect(adsList(config, '/act_42/ads', {})).resolves.toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('refuses a history longer than the backstop, so a part is never taken for the whole', async () => {
  answerAsMeta(fetch, () => ({ body: { data: [{ id: 'x' }], paging: { cursors: { after: 'more' }, next: 'more' } } }));
  await expect(adsList(config, '/act_42/ads', {})).rejects.toThrow('nothing was saved');
  expect(fetch).toHaveBeenCalledTimes(MAX_PAGES);
});

it('passes on Meta’s own words when it refuses', async () => {
  answerAsMeta(fetch, () => ({ status: 400, body: { error: { message: 'Ad account owner has NOT grant ads_read', code: 200 } } }));
  await expect(adsGet(config, '/act_42', {})).rejects.toThrow('Facebook: Ad account owner has NOT grant ads_read');
});
