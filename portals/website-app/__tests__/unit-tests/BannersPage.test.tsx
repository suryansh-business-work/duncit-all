import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { BannersPage } from '../../src/pages/website';
import {
  DELETE_WEBSITE_BANNER,
  SET_WEBSITE_BANNER_ENABLED,
  SET_WEBSITE_BANNER_PRIORITY,
  WEBSITE_BANNER_SITES,
  WEBSITE_BANNERS,
} from '../../src/pages/website/banners/queries';
import { renderWithProviders } from '../testkit';
import { en } from '../en';
import { answerQuery, mutationOf, queryOptions, resetApollo } from '../hooks-mock';
import { bannerSites, makeBanner, makePageBanner } from '../mocks/banners.mock';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: vi.fn(), notifyError: vi.fn() }));

const strip = makeBanner({ enabled: true });
const top = makeBanner({ id: 'b2', name: 'Top offer', priority: 9999, track_id: 'TS-TOP999', figures: null });
const page = makePageBanner({ priority: 0, pages: [] });

const mount = (entry = '/banners') => renderWithProviders(<></>, { initialEntries: [entry], routes: <Route path="/banners" element={<BannersPage />} /> });
const rowOf = async (name: string) => (await screen.findByText(name)).closest('[role="row"]') as HTMLElement;

beforeEach(() => {
  resetApollo();
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(notifyError).mockClear();
  answerQuery(WEBSITE_BANNER_SITES, { data: { websiteBannerSites: bannerSites() } });
});

describe('BannersPage', () => {
  it('lists the top strips with their tracking id, websites, theme and what was counted', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [strip, top] } });
    mount();
    expect(screen.getByText(en('websiteApp.banners.title'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.banners.consentNote'))).toBeInTheDocument();
    const row = await rowOf('Launch offer');
    expect(within(row).getByText('TS-ABC234')).toBeInTheDocument();
    expect(within(row).getByText('First 3 months free, 0% commission')).toBeInTheDocument();
    expect(within(row).getByText('Duncit Partners')).toBeInTheDocument();
    expect(within(row).getByText(en('websiteApp.banners.theme.SUNSET'))).toBeInTheDocument();
    expect(within(row).getByText(en('websiteApp.banners.ctrValue', { ctr: 4.5 }))).toBeInTheDocument();
    expect(within(row).getByText('200')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: en('websiteApp.banners.copyTrackId', { name: 'Launch offer' }) })).toBeInTheDocument();
    expect(within(await rowOf('Top offer')).getByText(en('websiteApp.banners.ctrValue', { ctr: 0 }))).toBeInTheDocument();
    expect(queryOptions.get(WEBSITE_BANNERS)?.variables).toEqual({ kind: 'STRIP', days: 30 });
  });

  it('shows the page banners on their tab, with where they show, and counts over the days picked', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [page] } });
    mount('/banners?selectedtab=PAGE');
    const row = await rowOf('Blog host banner');
    expect(within(row).getByText(en('websiteApp.banners.placementValue', { position: en('websiteApp.banners.position.MIDDLE'), pages: en('websiteApp.banners.allPages') }))).toBeInTheDocument();
    expect(within(row).getByText('Host with Duncit')).toBeInTheDocument();
    expect(screen.queryByText(en('websiteApp.banners.colTermsClicks'))).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: en('websiteApp.banners.days') }));
    fireEvent.click(await screen.findByRole('option', { name: en('websiteApp.banners.daysOption', { days: 90 }) }));
    await waitFor(() => expect(queryOptions.get(WEBSITE_BANNERS)?.variables).toEqual({ kind: 'PAGE', days: 90 }));
  });

  it('names a page banner by its picture and its pages when it has them', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [makePageBanner({ style: 'IMAGE', heading: '', image_alt: 'Diwali offer', pages: ['/', '/blog/*'], sites: ['ADS', 'MAIN'] })] } });
    answerQuery(WEBSITE_BANNER_SITES, { error: new Error('down') });
    mount('/banners?selectedtab=PAGE');
    const row = await rowOf('Blog host banner');
    expect(within(row).getByText('Diwali offer')).toBeInTheDocument();
    expect(within(row).getByText('ADS, MAIN')).toBeInTheDocument();
    expect(within(row).getByText(en('websiteApp.banners.placementValue', { position: en('websiteApp.banners.position.MIDDLE'), pages: '/, /blog/*' }))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.banners.sitesFailed'))).toBeInTheDocument();
  });

  it('switches a banner off and on, and says so', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [strip] } });
    mount();
    const live = await screen.findByRole('switch', { name: en('websiteApp.banners.liveLabel', { name: 'Launch offer' }) });
    fireEvent.click(live);
    await waitFor(() => expect(mutationOf(SET_WEBSITE_BANNER_ENABLED)).toHaveBeenCalledWith({ variables: { id: 'b1', enabled: false } }));
    expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.banners.turnedOff', { name: 'Launch offer' }));
    mutationOf(SET_WEBSITE_BANNER_ENABLED).mockRejectedValueOnce(new Error('Network down'));
    fireEvent.click(live);
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
  });

  it('switches a draft on', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [makeBanner()] } });
    mount();
    fireEvent.click(await screen.findByRole('switch', { name: en('websiteApp.banners.liveLabel', { name: 'Launch offer' }) }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.banners.turnedOn', { name: 'Launch offer' })));
  });

  it('moves a banner up or down within the limits', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [strip, top] } });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: en('websiteApp.banners.moveUp', { name: 'Launch offer' }) }));
    await waitFor(() => expect(mutationOf(SET_WEBSITE_BANNER_PRIORITY)).toHaveBeenCalledWith({ variables: { id: 'b1', priority: 6 } }));
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.banners.moveDown', { name: 'Launch offer' }) }));
    await waitFor(() => expect(mutationOf(SET_WEBSITE_BANNER_PRIORITY)).toHaveBeenCalledWith({ variables: { id: 'b1', priority: 4 } }));
    expect(screen.getByRole('button', { name: en('websiteApp.banners.moveUp', { name: 'Top offer' }) })).toBeDisabled();
    mutationOf(SET_WEBSITE_BANNER_PRIORITY).mockRejectedValueOnce(new Error('Network down'));
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.banners.moveDown', { name: 'Top offer' }) }));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
  });

  it('deletes a banner only after a yes', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [strip] } });
    mount();
    const remove = await screen.findByRole('button', { name: en('websiteApp.banners.deleteBanner', { name: 'Launch offer' }) });
    fireEvent.click(remove);
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(en('websiteApp.banners.deleteBody', { name: 'Launch offer' }))).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: en('shell.common.cancel') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mutationOf(DELETE_WEBSITE_BANNER)).not.toHaveBeenCalled();
    fireEvent.click(remove);
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en('shell.common.delete') }));
    await waitFor(() => expect(mutationOf(DELETE_WEBSITE_BANNER)).toHaveBeenCalledWith({ variables: { id: 'b1' } }));
    expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.banners.deleted'));
  });

  it('says so when a delete fails', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [strip] } });
    mutationOf(DELETE_WEBSITE_BANNER).mockRejectedValueOnce(new Error('Network down'));
    mount();
    fireEvent.click(await screen.findByRole('button', { name: en('websiteApp.banners.deleteBanner', { name: 'Launch offer' }) }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: en('shell.common.delete') }));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
  });

  it('opens a new banner and an existing one in the editor', async () => {
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [strip] } });
    mount();
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.banners.newStrip') }));
    expect(await screen.findByRole('dialog', { name: en('websiteApp.banners.form.newStripTitle') })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en('shell.common.cancel') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: en('websiteApp.banners.editBanner', { name: 'Launch offer' }) }));
    expect(await screen.findByDisplayValue('First 3 months free, 0% commission')).toBeInTheDocument();
  });

  it('shows a placeholder while loading, an empty table, and says so when the banners cannot be read', async () => {
    answerQuery(WEBSITE_BANNERS, { loading: true });
    const { unmount } = mount();
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    answerQuery(WEBSITE_BANNERS, { data: { websiteBanners: [] } });
    const second = mount('/banners?selectedtab=PAGE');
    expect(await screen.findByText(en('websiteApp.banners.emptyPages'))).toBeInTheDocument();
    second.unmount();
    answerQuery(WEBSITE_BANNERS, { error: new Error('down') });
    mount();
    expect(screen.getByText(en('websiteApp.banners.loadFailed'))).toBeInTheDocument();
  });
});
