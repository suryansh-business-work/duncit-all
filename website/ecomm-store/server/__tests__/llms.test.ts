import { afterEach, describe, expect, it, vi } from 'vitest';

import { llmsTxt } from '../llms';

const mocks = vi.hoisted(() => ({ askApi: vi.fn(), seoSettings: vi.fn() }));
vi.mock('../api', () => ({ askApi: mocks.askApi }));
vi.mock('../pages', () => ({ seoSettings: mocks.seoSettings }));
vi.mock('../config', () => ({ siteUrl: () => 'https://ecomm.duncit.com' }));

const settings = {
  store_name: 'Duncit [Pet] Store',
  seo_description: 'Food and care\nfor pets.',
  tagline: 'Happy tails.',
  store_enabled: true,
  support_email: 'care@duncit.com',
  support_phone: '',
};

afterEach(() => {
  mocks.askApi.mockReset();
  mocks.seoSettings.mockReset();
});

describe('llms.txt', () => {
  it('names the store and links its shop, aisles, help pages and contact', async () => {
    mocks.seoSettings.mockResolvedValue(settings);
    mocks.askApi.mockResolvedValue({ storeNavigation: { categories: [{ name: 'Dog food', slug: 'pet food' }] } });
    const text = await llmsTxt();
    expect(text).toMatch(/^# Duncit {1,2}Pet {1,2}Store\n\n> Food and care for pets\.\n/);
    expect(text).toContain('](https://ecomm.duncit.com/shop)');
    expect(text).toContain('- [Dog food](https://ecomm.duncit.com/c/pet%20food)');
    expect(text).toContain('](https://ecomm.duncit.com/pages/returns)');
    expect(text).toContain('- care@duncit.com\n');
  });

  it('uses the tagline without a search description, and lists no aisles when they cannot be read', async () => {
    mocks.seoSettings.mockResolvedValue({ ...settings, seo_description: '', support_email: '' });
    mocks.askApi.mockResolvedValue(null);
    const text = await llmsTxt();
    expect(text).toContain('> Happy tails.');
    expect(text).not.toContain('/c/');
    expect(text).not.toContain('@');
  });

  it('says only who a closed store is', async () => {
    mocks.seoSettings.mockResolvedValue({ ...settings, seo_description: '', tagline: '', store_enabled: false });
    expect(await llmsTxt()).toBe('# Duncit  Pet  Store\n');
  });

  it('answers nothing while the API cannot describe the store', async () => {
    mocks.seoSettings.mockResolvedValue(null);
    await expect(llmsTxt()).resolves.toBeNull();
  });
});
