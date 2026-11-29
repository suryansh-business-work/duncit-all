import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { renderWithProviders } from '../testkit';
import { assetErrorMock, assetMock, bannerErrorMock, bannerMock, deleteBannerMock, makeAsset, makeBanner, updateBannerMock } from '../mocks/banners.mock';
import type { PodBanner } from '../../src/pages/banners-page/queries';

const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_EDITOR'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date) => `fmt:${d.toISOString()}` }),
}));
const dialogsMock = vi.hoisted(() => ({ confirm: vi.fn(), notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  useConfirm: () => dialogsMock.confirm,
  notify: dialogsMock.notify,
}));
/** The calendar composer is its own suite's subject; here it only has to open with the banner as its picture. */
vi.mock('../../src/pages/social-accounts-page/publish/ComposerDialog', () => ({
  default: ({ request, onClose }: { request: { media_url?: string } | null; onClose: () => void }) =>
    request ? (
      <div data-testid="composer">
        {request.media_url}
        <button type="button" onClick={onClose}>
          close-composer
        </button>
      </div>
    ) : null,
}));
vi.mock('../../src/pages/social-accounts-page/useSocialSetup', () => ({ useSocialSetup: () => ({ accounts: [] }) }));

import BannerDetailPage from '../../src/pages/banners-page/detail/BannerDetailPage';
import { prettyDesign } from '../../src/pages/banners-page/detail/DesignJsonBlock';

const background = makeAsset({ id: 'bg1', name: 'Dawn sky', kind: 'BACKGROUND' });
const banner = makeBanner();

const mount = (shown: PodBanner, mocks: MockedResponse[] = []) =>
  renderWithProviders(<BannerDetailPage />, {
    initialEntries: [`/studio/banners/${shown.id}`],
    mocks,
    routes: (
      <>
        <Route path="/studio/banners/:bannerId" element={<BannerDetailPage />} />
        <Route path="/studio/banners" element={<div>banners-list-route</div>} />
      </>
    ),
  });

/** The banner, its background and its logo — the logo has since left the Media Library. */
const templateMocks = () => [bannerMock(banner), assetMock(background), assetErrorMock('a1'), assetErrorMock('a1')];

beforeEach(() => {
  userCtx.roles = ['MARKETING_EDITOR'];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('Banner detail', () => {
  it('shows the banner at its own shape with everything it was made from', async () => {
    mount(banner, templateMocks());
    const image = await screen.findByTestId('banner-image');
    expect(image).toHaveAttribute('src', banner.image_url);
    expect(image).toHaveAttribute('alt', 'Banner: Sunset run · Portrait');
    expect(image).toHaveAttribute('width', '1080');
    expect(image).toHaveAttribute('height', '1350');
    const facts = screen.getByTestId('banner-facts');
    expect(within(facts).getByRole('link', { name: 'Sunset run' })).toHaveAttribute('href', banner.pod_url);
    expect(facts).toHaveTextContent('Portrait · 1080 × 1350');
    expect(facts).toHaveTextContent('Duncit style');
    expect(facts).toHaveTextContent('Sport night');
    expect(facts).toHaveTextContent('Run at dawn');
    expect(screen.getByTestId('promo-tracking-url')).toHaveTextContent('https://duncit.com/aB3xY9Zq');
    expect(facts).toHaveTextContent('Asha, fmt:2026-11-28T10:00:00.000Z');
    expect(facts).toHaveTextContent('Ravi, fmt:2026-11-29T09:00:00.000Z');
    expect(await screen.findByTestId('asset-bg1')).toHaveTextContent('Dawn sky');
    expect(await screen.findByTestId('asset-missing-a1')).toHaveTextContent('This image is no longer in the Media Library.');
    expect(screen.queryByTestId('banner-design')).not.toBeInTheDocument();
  });

  it('changes a template banner and shows it redrawn', async () => {
    const input = { size: 'PORTRAIT' as const, name: 'Sunset run · Portrait', style: 'SPORT_NIGHT' as const, background_asset_id: 'bg1', photo_asset_id: null, logo_asset_ids: ['a1'], sticker_asset_id: null, headline: 'Dawn run', cta_text: null };
    const saved = makeBanner({ template: { ...banner.template!, headline: 'Dawn run' } });
    mount(banner, [...templateMocks(), updateBannerMock('b1', input, saved)]);
    fireEvent.click(await screen.findByTestId('banner-edit'));
    const dialog = await screen.findByRole('dialog', { name: 'Change the banner' });
    expect(within(dialog).queryByTestId('pod-target-field')).not.toBeInTheDocument();
    const headline = within(dialog).getByRole('textbox', { name: 'Headline' });
    expect(headline).toHaveValue('Run at dawn');
    fireEvent.change(headline, { target: { value: 'Dawn run' } });
    fireEvent.click(within(dialog).getByTestId('banner-form-submit'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Banner redrawn: Sunset run · Portrait', 'success'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change the banner' })).not.toBeInTheDocument());
    expect(screen.getByTestId('banner-facts')).toHaveTextContent('Dawn run');
  });

  it('keeps the change dialog open with the reason when the redraw fails', async () => {
    const input = { size: 'PORTRAIT' as const, name: 'Sunset run · Portrait', style: 'SPORT_NIGHT' as const, background_asset_id: 'bg1', photo_asset_id: null, logo_asset_ids: ['a1'], sticker_asset_id: null, headline: 'Run at dawn', cta_text: null };
    mount(banner, [...templateMocks(), updateBannerMock('b1', input, null, 'That background was removed from the Media Library.')]);
    fireEvent.click(await screen.findByTestId('banner-edit'));
    const dialog = await screen.findByRole('dialog', { name: 'Change the banner' });
    fireEvent.click(within(dialog).getByTestId('banner-form-submit'));
    expect(await within(dialog).findByTestId('edit-banner-error')).toHaveTextContent('That background was removed from the Media Library.');
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId('banner-form-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change the banner' })).not.toBeInTheDocument());
  });

  it('deletes only after the confirm, then goes back to the list', async () => {
    dialogsMock.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mount(banner, [...templateMocks(), deleteBannerMock('b1')]);
    fireEvent.click(await screen.findByTestId('banner-delete'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalledTimes(1));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Delete Sunset run · Portrait?', destructive: true }));
    expect(screen.queryByText('banners-list-route')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('banner-delete'));
    expect(await screen.findByText('banners-list-route')).toBeInTheDocument();
    expect(dialogsMock.notify).toHaveBeenCalledWith('Banner deleted: Sunset run · Portrait', 'success');
  });

  it('opens the social composer with the banner as its picture', async () => {
    mount(banner, templateMocks());
    fireEvent.click(await screen.findByTestId('banner-post'));
    expect(await screen.findByTestId('composer')).toHaveTextContent(banner.image_url);
    fireEvent.click(screen.getByText('close-composer'));
    expect(screen.queryByTestId('composer')).not.toBeInTheDocument();
  });

  it('shows a chat-designed banner with its layout and no template change', async () => {
    const custom = makeBanner({
      id: 'b2',
      engine: 'CUSTOM',
      size: 'LANDSCAPE',
      width: 1200,
      height: 628,
      template: null,
      design_json: '{"background":{"color":"#101010"},"layers":[]}',
      asset_ids: [],
      updated_at: '2026-11-28T10:00:00.000Z',
    });
    mount(custom, [bannerMock(custom)]);
    const design = await screen.findByTestId('banner-design');
    expect(design).toHaveTextContent('A chat on the Duncit MCP connector wrote this layout.');
    expect(within(design).getByRole('button', { name: 'Layout (JSON)' })).toBeInTheDocument();
    expect(within(design).getByTestId('banner-design-json').textContent).toBe(prettyDesign(custom.design_json));
    expect(screen.queryByTestId('banner-edit')).not.toBeInTheDocument();
    expect(screen.getByTestId('banner-post')).toBeInTheDocument();
    const facts = screen.getByTestId('banner-facts');
    expect(facts).toHaveTextContent('AI chat layout');
    expect(facts).toHaveTextContent('Landscape · 1200 × 628');
    expect(facts).toHaveTextContent('The pod’s own photo and the Duncit logo.');
    expect(facts).not.toHaveTextContent('Redrawn');
  });

  it('names the automatic look when no style was chosen', async () => {
    const auto = makeBanner({ id: 'b3', template: { ...banner.template!, style: null, headline: '', cta_text: 'Join' }, asset_ids: [] });
    mount(auto, [bannerMock(auto)]);
    const facts = await screen.findByTestId('banner-facts');
    expect(facts).toHaveTextContent('Automatic, from the pod category');
    expect(facts).toHaveTextContent('Join');
    expect(facts).not.toHaveTextContent('Headline');
  });

  it('lets a reader download the file but not post, change or delete', async () => {
    userCtx.roles = ['MARKETING_READER'];
    mount(banner, templateMocks());
    const download = await screen.findByTestId('banner-download');
    expect(download).toHaveAttribute('href', banner.image_url);
    expect(download).toHaveAttribute('download');
    expect(screen.queryByTestId('banner-post')).not.toBeInTheDocument();
    expect(screen.queryByTestId('banner-edit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('banner-delete')).not.toBeInTheDocument();
  });

  it('says why the banner could not be read', async () => {
    mount(banner, [bannerErrorMock('b1', 'Banner not found')]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Banner not found');
    fireEvent.click(screen.getByTestId('banner-back'));
    expect(await screen.findByText('banners-list-route')).toBeInTheDocument();
  });
});

describe('prettyDesign', () => {
  it('indents a JSON layout and shows anything else as it was written', () => {
    expect(prettyDesign('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyDesign('not json')).toBe('not json');
  });
});
