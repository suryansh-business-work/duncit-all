import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { memberApp } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import PublishListingCard from '../../src/pages/app-builds/store-listing/PublishListingCard';
import StoreListingPage from '../../src/pages/app-builds/store-listing';

const answer = (platform: 'ANDROID' | 'IOS', app_details_sent: boolean, version_details_sent: boolean) =>
  mutation('PublishStoreListing').mockResolvedValue({ data: { publishStoreListing: { platform, app_details_sent, version_details_sent } } });

const press = () => fireEvent.click(screen.getByTestId('store-listing-publish'));

beforeEach(() => {
  resetOps();
  ops.confirm.mockResolvedValue(true);
});

describe('Send to the store', () => {
  it('asks first, sends the listing to Google Play and says so', async () => {
    answer('ANDROID', true, true);
    renderWithProviders(<PublishListingCard app={memberApp()} platform="ANDROID" />);
    expect(screen.getByText(/to Google Play now, without a release/)).toBeInTheDocument();
    press();
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Listing sent to Google Play.'));
    expect(ops.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: `Send ${memberApp().name} listing to Google Play?`, confirmLabel: 'Send to Google Play' })
    );
    expect(mutation('PublishStoreListing')).toHaveBeenCalledWith({ variables: { app: memberApp().app, platform: 'ANDROID' } });
  });

  it('sends nothing when the person says no', async () => {
    ops.confirm.mockResolvedValue(false);
    renderWithProviders(<PublishListingCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('PublishStoreListing')).not.toHaveBeenCalled();
  });

  it('reports a full App Store send as a success', async () => {
    answer('IOS', true, true);
    renderWithProviders(<PublishListingCard app={memberApp()} platform="IOS" />);
    expect(screen.getByText(/A live app takes its name and description with its next version/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send to the App Store' })).toBeInTheDocument();
    press();
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Listing sent to the App Store.'));
  });

  it.each([
    [true, false, 'Name, subtitle, privacy link and category sent.'],
    [false, true, 'Description, screenshots and review details sent.'],
    [false, false, 'Nothing on App Store Connect can be edited now'],
  ])('warns what waits for the next App Store version (app details %s, version details %s)', async (appSent, versionSent, text) => {
    answer('IOS', appSent, versionSent);
    renderWithProviders(<PublishListingCard app={memberApp()} platform="IOS" />);
    press();
    await waitFor(() => expect(ops.notify).toHaveBeenCalledWith(expect.stringContaining(text), 'warning', 8000));
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });

  it('shows the store refusal as an error', async () => {
    mutation('PublishStoreListing').mockRejectedValue(new Error('Store Listing is missing what Google Play needs: feature graphic.'));
    renderWithProviders(<PublishListingCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith(expect.stringContaining('feature graphic')));
  });

  it('says nothing when the answer is empty', async () => {
    mutation('PublishStoreListing').mockResolvedValue({ data: null });
    renderWithProviders(<PublishListingCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() => expect(mutation('PublishStoreListing')).toHaveBeenCalled());
    expect(ops.notifySuccess).not.toHaveBeenCalled();
    expect(ops.notify).not.toHaveBeenCalled();
    expect(ops.notifyError).not.toHaveBeenCalled();
  });

  it('cannot be pressed again while sending', () => {
    ops.mutLoading.PublishStoreListing = true;
    renderWithProviders(<PublishListingCard app={memberApp()} platform="ANDROID" />);
    expect(screen.getByTestId('store-listing-publish')).toBeDisabled();
    expect(screen.getByTestId('store-listing-publish')).toHaveTextContent('Sending…');
  });

  it('is on the Store Listing page only once the listing has loaded', () => {
    ops.q = { StoreListing: { loading: true } };
    const { unmount } = renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    expect(screen.queryByTestId('store-listing-publish-android')).not.toBeInTheDocument();
    unmount();
  });
});
