import { describe, expect, it } from 'vitest';
import { makeBanner, makePageBanner } from '../../../../../__tests__/mocks/banners.mock';
import { bannerSchema, toBannerInput, toBannerValues } from './banner.types';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${Object.values(options.vars).join(' ')}` : key);
const schema = bannerSchema(t);
const E = 'websiteApp.banners.form.errors';

const refused = (values: Record<string, unknown>) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('bannerSchema (the shared banner rules, worded by the console)', () => {
  it('opens a saved banner as it is and sends every field back, without its id, tracking id or counts', () => {
    const values = toBannerValues('STRIP', makeBanner());
    expect(refused(values)).toEqual([]);
    const input = toBannerInput(schema.parse(values));
    expect(input).toMatchObject({ kind: 'STRIP', name: 'Launch offer', text: 'First 3 months free, 0% commission', terms_label: 'T&C apply', priority: 5 });
    for (const gone of ['id', 'track_id', 'figures', '__typename']) expect(input).not.toHaveProperty(gone);
  });

  it('starts a new banner switched off, and refuses it until it has a name and its words', () => {
    expect(toBannerValues('PAGE', null)).toMatchObject({ kind: 'PAGE', enabled: false, sites: ['MAIN'] });
    expect(refused(toBannerValues('STRIP', null))).toEqual([`name: ${E}.nameRequired`, `text: ${E}.textRequired`]);
    expect(refused(toBannerValues('PAGE', null))).toEqual([`name: ${E}.nameRequired`, `heading: ${E}.headingRequired`]);
  });

  it('says what is wrong in the console’s words', () => {
    const page = toBannerValues('PAGE', makePageBanner());
    expect(refused({ ...page, priority: Number.NaN })).toEqual([`priority: ${E}.priority 9999`]);
    expect(refused({ ...page, link_url: 'http://x.com' })).toEqual([`link_url: ${E}.link`]);
    expect(refused({ ...page, style: 'IMAGE' })).toEqual([`image_desktop: ${E}.imageRequired`, `image_alt: ${E}.altRequired`]);
  });
});
