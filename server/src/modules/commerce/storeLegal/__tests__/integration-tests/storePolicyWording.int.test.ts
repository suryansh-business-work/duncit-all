import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getStoreSettings, StoreSettingsModel } from '@modules/commerce/store/storeSettings.model';
import { StorePageModel } from '@modules/commerce/store/storePage.model';
import { StorePolicyVersionModel } from '@modules/commerce/store/storePolicyVersion.model';
import { logs } from '@observability/log';
import { applyStoreWording } from '../../storePolicyWording';

type Wording = { returns_policy_html: string; terms_html: string };

/** The wording on the live store and on staging on 27 December 2026. */
const live: Wording[] = JSON.parse(readFileSync(join(__dirname, '../fixtures/store-wording.before.json'), 'utf8'));

const seed = async (wording: Partial<Wording>) => {
  const { _id } = await getStoreSettings();
  await StoreSettingsModel.updateOne({ _id }, { $set: wording });
};

describe('applyStoreWording', () => {
  it.each(live)('corrects the store wording once and adds its privacy page', async (wording) => {
    await seed(wording);
    expect(await applyStoreWording()).toEqual({ reworded: ['returns_policy_html', 'terms_html'], page_added: true });

    const { returns_policy_html: returns, terms_html: terms } = await getStoreSettings();
    expect(returns).toContain('defective, fake or not as described');
    expect(returns).toContain('There is no cancellation charge');
    for (const text of [returns, terms]) {
      expect(text).toContain('within 28 days');
      expect(text).toContain('href="/grievance"');
      // Never Duncit's own desk: the two are separate.
      expect(text).not.toMatch(/duncit\.com\/(grievance|legal)/);
    }
    expect(terms).toContain('Consumer Protection Act, 2019');
    // The words earlier buyers ordered under can still be produced.
    expect((await StorePolicyVersionModel.findOne({ slug: 'terms' }))?.content).toBe(wording.terms_html);
    expect((await StorePolicyVersionModel.findOne({ slug: 'returns' }))?.content).toBe(wording.returns_policy_html);

    expect(await StorePageModel.findOne({ slug: 'privacy-policy' })).toMatchObject({ show_in_footer: true, is_active: true });
    expect(await applyStoreWording()).toEqual({ reworded: [], page_added: false });
  });

  it("never replaces the store's own wording or its own privacy page", async () => {
    await seed({ returns_policy_html: '<p>Ours</p>', terms_html: '' });
    await StorePageModel.create({ title: 'Privacy', slug: 'privacy-policy', content_html: '<p>Our page</p>' });
    expect(await applyStoreWording()).toEqual({ reworded: [], page_added: false });
    expect((await getStoreSettings()).returns_policy_html).toBe('<p>Ours</p>');
    expect((await StorePageModel.findOne({ slug: 'privacy-policy' }))?.content_html).toBe('<p>Our page</p>');
  });

  it('keeps an edit the store saves at the same moment', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    await seed(live[0]);
    jest.spyOn(StoreSettingsModel, 'updateOne').mockResolvedValue({ modifiedCount: 0 } as never);
    expect((await applyStoreWording()).reworded).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
    jest.restoreAllMocks();
    expect((await getStoreSettings()).terms_html).toBe(live[0].terms_html);
  });
});
