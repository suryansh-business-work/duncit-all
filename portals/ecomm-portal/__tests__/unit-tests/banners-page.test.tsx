import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';

import { makeBannerSchema, toBannerValues, type BannerValues } from '../../src/pages/banners/banner-form';
import BannersPage from '../../src/pages/banners/BannersPage';
import type { StoreBanner } from '../../src/queries/banners';
import { renderConsole } from './harness';

const blank = (kind: 'STRIP' | 'PAGE') => toBannerValues(null, kind);
const banner = (over: Partial<StoreBanner>) => ({ ...blank('STRIP'), id: 'b1', sort_order: 0, name: 'Sale', text: 'Sale is on', starts_at: null, ends_at: null, __typename: 'StoreBanner', ...over });

const open = (path: string, rows: unknown[]) =>
  renderConsole(
    <Routes>
      <Route path="/banners/:tab" element={<BannersPage />} />
    </Routes>,
    { StoreAdminBanners: { storeAdminBanners: rows }, StoreAdminLinkTargets: { storeAdminLinkTargets: [] }, StoreSaveBanner: { storeSaveBanner: banner({}) } },
    path,
  );
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));

describe('Banners & strips', () => {
  it('lists the strips with where and when each shows', async () => {
    const { asked } = open('/banners/strips', [banner({}), banner({ id: 'b3', name: 'Soon', starts_at: '2026-12-31T00:00:00.000Z' }), banner({ id: 'b2', name: 'Old', is_active: false, pages: ['/deals'], ends_at: '2026-12-31T00:00:00.000Z' })]);
    const [first, soon, second] = await screen.findAllByRole('listitem');
    expect(asked('StoreAdminBanners')[0]).toEqual({ kind: 'STRIP' });
    expect(within(first).getByText('ecommPortal.banners.everyPage')).toBeTruthy();
    expect(within(soon).getByText('ecommPortal.homePage.schedule')).toBeTruthy();
    expect(within(second).getByText('/deals')).toBeTruthy();
    expect(within(second).getByText('shell.common.inactive')).toBeTruthy();
    expect(within(second).getByText('ecommPortal.homePage.schedule')).toBeTruthy();
  });

  it('goes to the page banners, and to the strips from an address it does not know', async () => {
    const { asked } = open('/banners/nowhere', []);
    expect(await screen.findByText('ecommPortal.banners.stripsEmpty')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'ecommPortal.banners.tabPages' }));
    expect(await screen.findByText('ecommPortal.banners.pagesEmpty')).toBeTruthy();
    await waitFor(() => expect(asked('StoreAdminBanners')).toContainEqual({ kind: 'PAGE' }));
  });

  it('adds a strip that runs across', async () => {
    const { asked } = open('/banners/strips', []);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.banners.addStrip' }));
    save();
    expect((await screen.findAllByText('ecommPortal.form.required')).length).toBe(2);
    type(/shell\.common\.name/, 'Diwali');
    type(/ecommPortal\.banners\.text/, 'Lights and treats');
    expect(screen.queryByLabelText('ecommPortal.banners.speed')).toBeNull();
    fireEvent.mouseDown(screen.getByLabelText('ecommPortal.banners.motion'));
    fireEvent.click(await screen.findByRole('option', { name: 'ecommPortal.banners.motionMarquee' }));
    expect(await screen.findByLabelText('ecommPortal.banners.speed')).toBeTruthy();
    save();
    await waitFor(() => expect(asked('StoreSaveBanner')).toHaveLength(1));
    expect(asked('StoreSaveBanner')[0]).toMatchObject({ id: null, input: { kind: 'STRIP', name: 'Diwali', text: 'Lights and treats', animation: 'MARQUEE', starts_at: null, ends_at: null } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('edits a picture banner, which needs its picture described', async () => {
    const row = banner({ kind: 'PAGE', name: 'Hero', style: 'IMAGE', image_url: 'https://img.test/a.jpg', starts_at: '2026-12-01T00:00:00.000Z', ends_at: '2026-12-31T00:00:00.000Z' });
    const { asked } = open('/banners/page-banners', [row]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    expect(screen.queryByLabelText(/ecommPortal\.banners\.heading/)).toBeNull();
    save();
    expect(await screen.findByText('ecommPortal.form.required')).toBeTruthy();
    type(/ecommPortal\.form\.imageAlt/, 'A dog in a raincoat');
    save();
    await waitFor(() => expect(asked('StoreSaveBanner')).toHaveLength(1));
    expect(asked('StoreSaveBanner')[0]).toMatchObject({ id: 'b1', input: { image_alt: 'A dog in a raincoat', starts_at: row.starts_at } });
    expect((asked('StoreSaveBanner')[0].input as Record<string, unknown>).sort_order).toBeUndefined();
  });

  it('edits a strip that has no dates', async () => {
    open('/banners/strips', [banner({})]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.a11y.editNamed' }));
    expect((screen.getByLabelText(/ecommPortal\.banners\.text/) as HTMLInputElement).value).toBe('Sale is on');
  });

  it('opens a page banner made of words', async () => {
    open('/banners/page-banners', []);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.banners.addPage' }));
    expect(screen.getByLabelText(/ecommPortal\.banners\.heading/)).toBeTruthy();
    expect(screen.queryByLabelText(/ecommPortal\.form\.imageAlt/)).toBeNull();
  });
});

describe('what a banner is missing', () => {
  const schema = makeBannerSchema((key) => key);
  const wrong = (over: Partial<BannerValues>, kind: 'STRIP' | 'PAGE' = 'PAGE') => {
    const result = schema.safeParse({ ...blank(kind), name: 'N', ...over });
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  };

  it.each([
    ['STRIP', { text: 'T' }, []],
    ['STRIP', { text: 'T', terms_link: '/pages/terms' }, ['terms_label']],
    ['STRIP', { text: 'T', terms_label: 'Terms' }, ['terms_link']],
    ['PAGE', { heading: 'H' }, []],
    ['PAGE', { heading: 'H', link: '/deals' }, ['link_label']],
    ['PAGE', { link: '/deals', link_label: 'Go' }, ['heading']],
    ['PAGE', { style: 'IMAGE' }, ['image_url', 'image_alt']],
    ['PAGE', { heading: 'H', pages: ['deals'] }, ['pages']],
    ['PAGE', { heading: 'H', pages: ['/p/*', '/deals'] }, []],
    ['PAGE', { heading: 'H', starts_at: '2026-12-02', ends_at: '2026-12-01' }, ['ends_at']],
    ['PAGE', { heading: 'H', image_url: 'http://img.test/a.jpg' }, ['image_url']],
  ] as const)('%s %j: %j', (kind, over, fields) => {
    expect(wrong(over as Partial<BannerValues>, kind)).toEqual(fields);
  });
});
