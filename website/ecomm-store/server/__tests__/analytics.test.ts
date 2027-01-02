import { afterEach, describe, expect, it, vi } from 'vitest';

import { analyticsTags, withAnalyticsTags } from '../analytics';

const askApi = vi.hoisted(() => vi.fn());
vi.mock('../api', () => ({ askApi }));

afterEach(() => askApi.mockReset());

describe('analyticsTags', () => {
  it('reads the store tags from the API', async () => {
    askApi.mockResolvedValue({ googleAnalyticsTag: 'G-ABC1234567', storeSettings: { meta_pixel_id: '123456789012345' } });
    await expect(analyticsTags()).resolves.toEqual({ ga: 'G-ABC1234567', pixel: '123456789012345' });
    expect(askApi.mock.calls[0][0]).toContain('googleAnalyticsTag(site: ECOMM)');
  });

  it('answers an empty Google tag when the store has none', async () => {
    askApi.mockResolvedValue({ googleAnalyticsTag: null, storeSettings: { meta_pixel_id: '' } });
    await expect(analyticsTags()).resolves.toEqual({ ga: '', pixel: '' });
  });

  it('answers null when the API cannot say', async () => {
    askApi.mockResolvedValue(null);
    await expect(analyticsTags()).resolves.toBeNull();
  });
});

describe('withAnalyticsTags', () => {
  const page = '<html><head></head><body></body></html>';

  it('writes the tags at the end of the head, escaped so a value cannot close the script', () => {
    const html = withAnalyticsTags(page, { ga: '</script>$&', pixel: '' });
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toMatch(/window\.__DUNCIT_ANALYTICS__=.*\$&.*<\/script>\n {2}<\/head>/);
  });

  it('leaves the page alone without tags', () => {
    expect(withAnalyticsTags(page, null)).toBe(page);
  });
});
