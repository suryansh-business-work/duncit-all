import { Types } from 'mongoose';
import { storeAdminBannersService, storeLiveBanners } from '../../store.banners.service';
import { StoreBannerModel } from '../../storeBanner.model';

/** The pet store's own strips and page banners: what may be saved, and what a shopper is shown. */

const DAY = 86_400_000;
const later = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const strip = (over: Record<string, unknown> = {}) => ({ kind: 'STRIP', name: 'Sale', text: 'Sale is on', is_active: true, ...over });
const page = (over: Record<string, unknown> = {}) => ({ kind: 'PAGE', name: 'Deal', heading: 'Big deal', is_active: true, ...over });
const save = (input: Record<string, unknown>, id?: string) => storeAdminBannersService.save(id, input);

describe('saving a banner', () => {
  it('fills what was left out with the plain choices and numbers it after the others of its kind', async () => {
    const first = await save(strip());
    expect(first).toMatchObject({ theme: 'INK', icon: 'NONE', animation: 'NONE', marquee_speed: 'NORMAL', dismissible: true, pages: [], sort_order: 0, starts_at: null });
    expect((await save(strip({ name: 'Second', starts_at: later(1), ends_at: later(2) }))).sort_order).toBe(1);
    expect((await save(page())).sort_order).toBe(0);
    expect((await storeAdminBannersService.list('STRIP')).map((b) => b.name)).toEqual(['Sale', 'Second']);
  });

  it.each([
    ['a nameless one', strip({ name: ' ' }), 'Enter a name'],
    ['a strip with no text', strip({ text: '' }), 'Enter the text of the strip'],
    ['terms with no words', strip({ terms_link: '/pages/terms' }), 'Terms need both a link and its words'],
    ['a page banner with no heading', page({ heading: '' }), 'Enter a heading'],
    ['a button with no words', page({ link: '/deals' }), 'Enter the words on the button'],
    ['a picture banner with no picture', page({ style: 'IMAGE' }), 'Add the picture'],
    ['a picture nobody described', page({ style: 'IMAGE', image_url: 'https://img.duncit.com/a.jpg' }), 'Describe the picture for shoppers who cannot see it'],
    ['an insecure picture', page({ image_url: 'http://img.duncit.com/a.jpg' }), 'image_url must be an https:// address'],
    ['a look it does not have', strip({ theme: 'NEON' }), 'theme must be one of INK, RED, SAND, LIGHT'],
    ['too long a line', strip({ text: 'x'.repeat(161) }), 'text is too long: 160 characters at most'],
    ['a date that is not one', strip({ starts_at: 'soon' }), 'starts_at is not a date'],
    ['an end before its start', strip({ starts_at: later(2), ends_at: later(1) }), 'The end must come after the start'],
    ['a page of another site', page({ pages: ['//evil.test'] }), '"//evil.test" is not a page of the store: start it with /, and end it with * for every page under it'],
  ])('refuses %s', async (_what, input, message) => {
    await expect(save(input)).rejects.toThrow(message);
    expect(await StoreBannerModel.countDocuments()).toBe(0);
  });

  it('refuses a link that is neither a store page nor secure', async () => {
    await expect(save(strip({ link: 'javascript:alert(1)' }))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('edits in place, never turns a strip into a page banner, and says when one is gone', async () => {
    const { id } = await save(strip());
    expect(await save(strip({ text: 'Last day', theme: 'RED' }), id)).toMatchObject({ id, text: 'Last day', theme: 'RED' });
    await expect(save(page(), id)).rejects.toThrow('That banner no longer exists');
    await expect(save(strip(), new Types.ObjectId().toHexString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('keeps a whole picture banner, reorders and deletes', async () => {
    const picture = await save(page({ style: 'IMAGE', image_url: 'https://img.duncit.com/a.jpg', image_alt: 'A dog in a raincoat', pages: ['/p/*', '/deals'], position: 'BOTTOM' }));
    expect(picture).toMatchObject({ pages: ['/p/*', '/deals'], position: 'BOTTOM' });
    const second = await save(page({ name: 'Second' }));
    await storeAdminBannersService.reorder([second.id, picture.id]);
    expect((await storeAdminBannersService.list('PAGE')).map((b) => b.id)).toEqual([second.id, picture.id]);
    await storeAdminBannersService.remove(second.id);
    expect(await storeAdminBannersService.list('PAGE')).toHaveLength(1);
  });
});

describe('storeLiveBanners', () => {
  it('shows only what is switched on and inside its dates', async () => {
    await save(strip({ name: 'on' }));
    await save(strip({ name: 'off', is_active: false }));
    await save(strip({ name: 'early', starts_at: later(1) }));
    await save(strip({ name: 'over', ends_at: later(-1) }));
    await save(page({ name: 'open', starts_at: later(-1), ends_at: later(1) }));
    expect((await storeLiveBanners()).map((b) => b.name).sort((a, b) => a.localeCompare(b))).toEqual(['on', 'open']);
  });
});
