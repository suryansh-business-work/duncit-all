import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { renderWithProviders } from '../testkit';
import { createBannerErrorMock, createBannerMock, makeAsset, makeBanner, makeTarget, pickerMock, targetErrorMock, targetMock } from '../mocks/banners.mock';
import { POD_PROMO_CANDIDATES } from '../../src/pages/pod-promos-page/queries';

const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_EDITOR'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: () => 'Sat 6 Dec, 6:00 AM' }),
}));
const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));

import NewBannerPage from '../../src/pages/banners-page/new/NewBannerPage';

const LINK = 'https://app.duncit.com/club/run-club/pod/abc123';
const candidatesMock: MockedResponse = {
  request: { query: POD_PROMO_CANDIDATES, variables: { search: null } },
  result: { data: { podPromoCandidates: [{ __typename: 'PodPromoCandidate', id: 'pod1', title: 'Sunset run', starts_at: '2026-12-06T00:30:00.000Z', club_name: 'Run Club', promo_status: null }] } },
};
const background = makeAsset({ id: 'bg1', name: 'Dawn sky', kind: 'BACKGROUND' });
const blankInput = { pod: 'pod1', size: 'PORTRAIT' as const, name: null, style: null, background_asset_id: null, photo_asset_id: null, logo_asset_ids: [], sticker_asset_id: null, headline: null, cta_text: null };

const mount = (mocks: MockedResponse[] = []) =>
  renderWithProviders(<NewBannerPage />, {
    initialEntries: ['/studio/banners/new'],
    mocks: [candidatesMock, ...mocks],
    routes: (
      <>
        <Route path="/studio/banners/new" element={<NewBannerPage />} />
        <Route path="/studio/banners/:id" element={<div>banner-detail-route</div>} />
        <Route path="/studio/banners" element={<div>banners-list-route</div>} />
      </>
    ),
  });

const findByLink = async (link = LINK) => {
  fireEvent.click(screen.getByTestId('pod-mode-link'));
  fireEvent.change(screen.getByTestId('pod-link-input'), { target: { value: link } });
  fireEvent.click(screen.getByTestId('pod-link-find'));
};

beforeEach(() => {
  userCtx.roles = ['MARKETING_EDITOR'];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('New banner: the pod', () => {
  it('finds the pod from a pasted link and shows the words the banner will carry', async () => {
    mount([targetMock(LINK)]);
    await findByLink();
    const card = await screen.findByTestId('pod-target-card');
    expect(card).toHaveTextContent('Sunset run');
    expect(card).toHaveTextContent('Run Club · Pune');
    expect(card).toHaveTextContent('Saturday · 6 Dec · 6:00 AM');
    expect(card).toHaveTextContent('Baner Hills');
    expect(card).toHaveTextContent('₹299');
    expect(within(card).getByRole('img', { name: 'Photo of Sunset run' })).toHaveAttribute('src', 'https://ik.imagekit.io/duncit/pods/run.jpg');
  });

  it('finds the pod on Enter in the link box without submitting the banner', async () => {
    mount([targetMock(LINK)]);
    fireEvent.click(screen.getByTestId('pod-mode-link'));
    const input = screen.getByTestId('pod-link-input');
    fireEvent.change(input, { target: { value: `  ${LINK}  ` } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByTestId('pod-target-card')).toBeInTheDocument();
    expect(screen.queryByTestId('new-banner-error')).not.toBeInTheDocument();
    expect(screen.queryByText('Find the pod the banner is for.')).not.toBeInTheDocument();
  });

  it('says why a link was refused and shows no pod', async () => {
    mount([targetErrorMock(LINK, 'This pod is not published and public, so a banner cannot be made for it.')]);
    await findByLink();
    expect(await screen.findByTestId('pod-target-error')).toHaveTextContent('This pod is not published and public');
    expect(screen.queryByTestId('pod-target-card')).not.toBeInTheDocument();
  });

  it('finds a pod picked from the upcoming pods by its id', async () => {
    mount([targetMock('pod1', makeTarget({ city_name: '', time: '', price: 'Free', photo_urls: [] }))]);
    fireEvent.click(await screen.findByTestId('pod-candidate-pod1'));
    const card = await screen.findByTestId('pod-target-card');
    expect(card).toHaveTextContent('Sunset run');
    expect(within(card).queryByRole('img')).not.toBeInTheDocument();
  });

  it('forgets the found pod when switching how to find it', async () => {
    mount([targetMock(LINK)]);
    await findByLink();
    await screen.findByTestId('pod-target-card');
    fireEvent.click(screen.getByTestId('pod-mode-pick'));
    expect(screen.queryByTestId('pod-target-card')).not.toBeInTheDocument();
    expect(await screen.findByTestId('pod-picker')).toBeInTheDocument();
  });

  it('ignores a slow answer for a pod the person already moved away from', async () => {
    mount([{ ...targetMock(LINK), delay: 50 }]);
    await findByLink();
    expect(screen.getByLabelText('Finding the pod…')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pod-mode-pick'));
    // Long enough for the slow answer to land; it must not bring the pod back.
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(screen.queryByTestId('pod-target-card')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Finding the pod…')).not.toBeInTheDocument();
  });

  it('asks for the pod before making anything', async () => {
    mount();
    fireEvent.click(screen.getByTestId('banner-form-submit'));
    expect(await screen.findByText('Find the pod the banner is for.')).toBeInTheDocument();
  });
});
describe('New banner: making it', () => {
  it('makes the banner from the found pod and the chosen image, then opens it', async () => {
    const input = { ...blankInput, size: 'STORY' as const, background_asset_id: 'bg1', headline: 'Run at dawn' };
    mount([targetMock(LINK), pickerMock('BACKGROUND', [background]), createBannerMock(input, makeBanner({ id: 'b7', name: 'Sunset run · Story' }))]);
    await findByLink();
    await screen.findByTestId('pod-target-card');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /^Size/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Story · 1080 × 1920' }));
    expect(await screen.findByText('Instagram and WhatsApp stories.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('banner-background_asset_id-choose'));
    fireEvent.click(await screen.findByTestId('asset-tile-bg1'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Background' })).not.toBeInTheDocument());
    fireEvent.change(screen.getByRole('textbox', { name: 'Headline' }), { target: { value: 'Run at dawn' } });
    fireEvent.click(screen.getByTestId('banner-form-submit'));
    expect(await screen.findByText('banner-detail-route')).toBeInTheDocument();
    expect(dialogsMock.notify).toHaveBeenCalledWith('Banner made: Sunset run · Story', 'success');
  });

  it('keeps every choice and says why when the server refuses the banner', async () => {
    mount([targetMock(LINK), createBannerErrorMock(blankInput, 'Rendering failed: the background could not be read.')]);
    await findByLink();
    await screen.findByTestId('pod-target-card');
    fireEvent.click(screen.getByTestId('banner-form-submit'));
    expect(await screen.findByTestId('new-banner-error')).toHaveTextContent('Rendering failed: the background could not be read.');
    expect(screen.getByTestId('pod-target-card')).toBeInTheDocument();
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('holds the button text to 18 characters before sending', async () => {
    mount([targetMock(LINK)]);
    await findByLink();
    await screen.findByTestId('pod-target-card');
    fireEvent.change(screen.getByRole('textbox', { name: 'Button text' }), { target: { value: 'Book your spot right now' } });
    expect(await screen.findByText('Keep the button text under 18 characters.')).toBeInTheDocument();
  });

  it('goes back to the list', async () => {
    mount();
    fireEvent.click(screen.getByTestId('new-banner-back'));
    expect(await screen.findByText('banners-list-route')).toBeInTheDocument();
  });

  it('tells a reader who may make banners instead of showing the form', () => {
    userCtx.roles = ['MARKETING_READER'];
    mount();
    expect(screen.getByTestId('banners-not-allowed')).toHaveTextContent('Only a marketing editor, a marketing manager, a city admin or a super admin can make banners.');
    expect(screen.queryByTestId('banner-form')).not.toBeInTheDocument();
  });
});
