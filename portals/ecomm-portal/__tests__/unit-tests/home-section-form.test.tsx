import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import HomeSectionForm from '../../src/pages/home-page/home-section-form';
import { toHomeSectionInput } from '../../src/pages/home-page/home-section-form/home-section.input';
import { findIssues } from '../../src/pages/home-page/home-section-form/home-section.rules';
import { toHomeSectionValues, type HomeSectionValues } from '../../src/pages/home-page/home-section-form/home-section.types';
import type { SectionKind, StoreSection } from '../../src/pages/home-page/queries';
import { SECTION_KINDS, SECTION_KIND_HINT_KEYS, SECTION_KIND_KEYS } from '../../src/pages/home-page/section-kinds';
import { renderConsole } from './harness';

const item = (over: Partial<StoreSection['items'][number]> = {}) => ({ id: 'i', eyebrow: 'e', title: 't', subtitle: 's', image_url: 'https://img.test/a.jpg', mobile_image_url: 'https://img.test/m.jpg', dark_image_url: 'https://img.test/d.jpg', dark_mobile_image_url: 'https://img.test/dm.jpg', video_url: 'https://media.test/a.mp4', cta_label: 'c', link: '/shop', ...over });

const saved = (kind: SectionKind, over: Partial<StoreSection> = {}): StoreSection => ({
  id: 's1',
  page: 'HOME',
  kind,
  title: '',
  subtitle: '',
  items: [],
  collection_id: null,
  category_ids: [],
  product_limit: 12,
  discount_tiers: [],
  product_source: 'MANUAL',
  product_ids: [],
  sort_order: 0,
  is_active: true,
  starts_at: null,
  ends_at: null,
  ...over,
});

const PUPPY = { id: 'puppy', product_name: 'Puppy food', title: 'Puppy food', sku: 'PUP', brand_name: 'Duncit', image_url: '', price: 275, status: 'APPROVED', __typename: 'StoreAdminProductRow' };
const ANSWERS = {
  StoreAdminLinkTargets: { storeAdminLinkTargets: [{ group: 'CATEGORY', label: 'Dog food', path: '/c/dog-food', __typename: 'StoreLinkTarget' }] },
  StorePickerSearch: { storeAdminProductsTable: { total: 1, rows: [PUPPY], __typename: 'StoreAdminProductsTable' } },
  StoreAdminPickerProducts: { storeAdminPickerProducts: [] },
};

const openForm = (initial: StoreSection | null) => {
  const onSubmit = vi.fn(async (_input: Record<string, unknown>) => undefined);
  renderConsole(<HomeSectionForm initial={initial} busy={false} onClose={() => undefined} onSubmit={onSubmit} collectionOptions={[]} categoryOptions={[]} />, ANSWERS);
  return onSubmit;
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));

describe('a section filled from another list', () => {
  it.each([
    ['COMBOS', 'ecommPortal.homePage.combosNote'],
    ['BREEDS', 'ecommPortal.homePage.breedsNote'],
  ] as const)('%s says where it is kept and asks how many to show', async (kind, note) => {
    const onSubmit = openForm(saved(kind));
    expect(await screen.findByText(note)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/ecommPortal\.homePage\.itemLimit/), { target: { value: '6' } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ kind, product_limit: 6, items: [] })));
  });
});

describe('the section kinds', () => {
  it('each have a name and a line saying what they draw', () => {
    expect(SECTION_KINDS).toContain('PRODUCT_FEATURE');
    expect(SECTION_KINDS).toContain('PET_PODS');
    for (const kind of SECTION_KINDS) {
      expect(SECTION_KIND_KEYS[kind]).toMatch(/^ecommPortal\.homePage\.kind/);
      expect(SECTION_KIND_HINT_KEYS[kind]).toMatch(/^ecommPortal\.homePage\.hint/);
    }
  });
});

describe('a product spotlight', () => {
  it('needs its product, then saves that one product and its figures', async () => {
    const onSubmit = openForm(saved('PRODUCT_FEATURE', { title: 'Real chicken first' }));
    expect(screen.getByText('ecommPortal.homePage.productFeatureTitleHint')).toBeTruthy();
    expect(screen.getByText('ecommPortal.homePage.noFacts')).toBeTruthy();
    save();
    expect(await screen.findByText('ecommPortal.homePage.featureProductRequired')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('ecommPortal.picker.search'), { target: { value: 'puppy' } });
    const results = await screen.findByRole('list', { name: 'ecommPortal.picker.results' });
    const add = within(results).getByRole('button') as HTMLButtonElement;
    fireEvent.click(add);
    await waitFor(() => expect(add.disabled).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.homePage.addFact' }));
    // The dialog's own title and subtitle come first, then the figure's two boxes.
    fireEvent.change(screen.getAllByLabelText('shell.common.title').at(-1) as HTMLElement, { target: { value: '30%' } });
    fireEvent.change(screen.getAllByLabelText('ecommPortal.homePage.subtitleField').at(-1) as HTMLElement, { target: { value: 'protein' } });
    expect(screen.queryByLabelText('ecommPortal.homePage.ctaLabel')).toBeNull();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ kind: 'PRODUCT_FEATURE', product_ids: ['puppy'], items: [{ title: '30%', subtitle: 'protein', link: '', image_url: '' }] });
  });
});

describe('a pack chart', () => {
  it('needs its one product, then saves only that product', async () => {
    const onSubmit = openForm(saved('PACK_VALUE', { title: 'Buy the bigger bag', items: [item()] }));
    expect(screen.getByText('ecommPortal.homePage.packValueTitleHint')).toBeTruthy();
    save();
    expect(await screen.findByText('ecommPortal.homePage.featureProductRequired')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('ecommPortal.picker.search'), { target: { value: 'puppy' } });
    const results = await screen.findByRole('list', { name: 'ecommPortal.picker.results' });
    fireEvent.click(within(results).getByRole('button'));
    expect(screen.queryByRole('button', { name: 'ecommPortal.homePage.addFact' })).toBeNull();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ kind: 'PACK_VALUE', product_ids: ['puppy'], items: [] });
  });
});

describe('a pet-pods band', () => {
  it('has only its words to set, and says where its pods come from', async () => {
    const onSubmit = openForm(saved('PET_PODS', { title: 'Pet pods', items: [item()], product_ids: ['left-over'] }));
    expect(screen.getByText('ecommPortal.homePage.petPodsNote')).toBeTruthy();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ kind: 'PET_PODS', title: 'Pet pods', items: [], product_ids: [] });
  });
});

describe('the other kinds', () => {
  it('keep their own fields: a slide has all of them, a strip only its button, brands none', () => {
    openForm(null);
    expect(screen.getByText('ecommPortal.homePage.noItems')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.homePage.addItem' }));
    expect(screen.getByLabelText('ecommPortal.homePage.ctaLabel')).toBeTruthy();
  });

  it('offer at most one button where the band has room for one', () => {
    openForm(saved('FREE_DELIVERY'));
    expect(screen.getByText('ecommPortal.homePage.noButton')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.homePage.addButton' }));
    expect(screen.getAllByLabelText('ecommPortal.homePage.ctaLabel')).toHaveLength(1);
    expect((screen.getByRole('button', { name: 'ecommPortal.homePage.addButton' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('say when there is nothing else to set', () => {
    openForm(saved('BRANDS'));
    expect(screen.getByText('ecommPortal.homePage.nothingElse')).toBeTruthy();
  });

  it('list pet tiles as optional', () => {
    openForm(saved('PET_TYPES'));
    expect(screen.getByText('ecommPortal.homePage.noTilesAuto')).toBeTruthy();
  });
});

describe('the newer bands', () => {
  it('ask a question and its answer', () => {
    openForm(saved('FAQS', { items: [item()] }));
    expect(screen.getByLabelText('ecommPortal.homePage.question')).toBeTruthy();
    expect(screen.getByLabelText('ecommPortal.homePage.answer')).toBeTruthy();
    expect(screen.getByText('ecommPortal.homePage.faqsItemHint')).toBeTruthy();
  });

  it('take a film with its poster', () => {
    openForm(saved('VIDEO', { items: [item()] }));
    expect(screen.getByLabelText(/ecommPortal\.homePage\.videoUrl/)).toBeTruthy();
    expect(screen.queryByLabelText('ecommPortal.homePage.mobileImage')).toBeNull();
  });

  it('take circles, or categories in their place', () => {
    openForm(saved('CATEGORY_ICONS'));
    expect(screen.getByText('ecommPortal.homePage.noCircles')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'ecommPortal.nav.categories' })).toBeTruthy();
  });

  it('pick categories for a grid, and how many products two tabs hold', () => {
    openForm(saved('CATEGORY_GRID'));
    expect(screen.getByText('ecommPortal.homePage.categoriesHint')).toBeTruthy();
    openForm(saved('PRODUCT_TABS'));
    expect(screen.getByLabelText('ecommPortal.homePage.productLimit')).toBeTruthy();
  });

  it.each([
    ['BLOG', 'ecommPortal.homePage.blogNote'],
    ['REVIEWS', 'ecommPortal.homePage.reviewsNote'],
  ] as const)('%s says where its content comes from', (kind, note) => {
    openForm(saved(kind));
    expect(screen.getByText(note)).toBeTruthy();
  });
});

describe('what a section sends', () => {
  const input = (section: StoreSection) => toHomeSectionInput(toHomeSectionValues(section));

  it('is only what its kind uses', () => {
    const picks = { product_ids: ['a', 'b'], items: [item(), item({ id: 'j' }), item({ id: 'k' }), item({ id: 'l' }), item({ id: 'm' })] };
    const feature = input(saved('PRODUCT_FEATURE', picks));
    expect(feature.product_ids).toEqual(['a']);
    expect(feature.product_source).toBeUndefined();
    expect(feature.items).toHaveLength(4);
    expect(feature.items[0]).toEqual({ eyebrow: '', title: 't', subtitle: 's', image_url: '', mobile_image_url: '', dark_image_url: '', dark_mobile_image_url: '', video_url: '', cta_label: '', link: '' });
    expect(input(saved('FREE_DELIVERY', picks)).items).toEqual([{ eyebrow: '', title: '', subtitle: '', image_url: '', mobile_image_url: '', dark_image_url: '', dark_mobile_image_url: '', video_url: '', cta_label: 'c', link: '/shop' }]);
    expect(input(saved('PRODUCT_SLIDER', picks))).toMatchObject({ product_ids: ['a', 'b'], product_source: 'MANUAL', items: [] });
    expect(input(saved('PRODUCT_SLIDER', { ...picks, product_source: 'NEWEST' })).product_ids).toEqual([]);
    expect(input(saved('HERO_SLIDER', picks)).items[0]).toMatchObject({ mobile_image_url: 'https://img.test/m.jpg', dark_mobile_image_url: 'https://img.test/dm.jpg', video_url: '' });
    // Only a slider and photos draw a phone picture; every band can have one for the dark look.
    expect(input(saved('USP_STRIP', picks)).items[0]).toMatchObject({ mobile_image_url: '', dark_mobile_image_url: '', dark_image_url: 'https://img.test/d.jpg' });
    expect(input(saved('VIDEO', picks)).items).toEqual([{ eyebrow: 'e', title: 't', subtitle: 's', image_url: 'https://img.test/a.jpg', mobile_image_url: '', dark_image_url: 'https://img.test/d.jpg', dark_mobile_image_url: '', video_url: 'https://media.test/a.mp4', cta_label: 'c', link: '/shop' }]);
    expect(input(saved('FAQS', picks)).items[0]).toMatchObject({ title: 't', subtitle: 's', image_url: '', link: '' });
    expect(input(saved('CATEGORY_ICONS', { ...picks, category_ids: ['c1'] }))).toMatchObject({ category_ids: ['c1'] });
  });
});

describe('what a section is missing', () => {
  const issues = (over: Partial<HomeSectionValues>) => findIssues({ ...toHomeSectionValues(null), ...over }).map((issue) => issue.key.split('.').at(-1));

  it('is named by the field that lacks it', () => {
    expect(issues({ kind: 'PRODUCT_FEATURE' })).toEqual(['featureProductRequired']);
    expect(issues({ kind: 'PRODUCT_FEATURE', product_ids: ['a'] })).toEqual([]);
    expect(issues({ kind: 'PET_PODS' })).toEqual([]);
    expect(issues({ kind: 'VIDEO' })).toEqual(['videoRequired']);
    expect(issues({ kind: 'VIDEO', items: [{ ...toHomeSectionValues(null).items[0], video_url: 'https://media.test/a.mp4' } as HomeSectionValues['items'][number]] })).toEqual([]);
  });
});
