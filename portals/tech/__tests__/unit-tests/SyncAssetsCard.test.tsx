import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { memberApp } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import SyncAssetsCard from '../../src/pages/app-builds/store-listing/SyncAssetsCard';
import StoreListingPage from '../../src/pages/app-builds/store-listing';

const item = (field: string, status: string, detail: string) => ({ field, label: `Label ${field}`, status, count: 1, detail });
const press = () => fireEvent.click(screen.getByTestId('store-listing-assets-sync'));

beforeEach(() => {
  resetOps();
  ops.confirm.mockResolvedValue(true);
});

describe('Sync store assets', () => {
  it('lists what is ready, what the listing has and what still needs real images', () => {
    ops.q.StoreAssetPlan = {
      data: {
        storeAssetPlan: [
          item('android_icon', 'READY', '1 file in the repository'),
          item('android_feature_graphic', 'SYNCED', 'Already in the listing'),
          item('android_phone_screenshots', 'MISSING', 'Nothing in app/crm-app/store/screenshots/play-phone. Real images are needed.'),
          item('android_tablet_10_screenshots', 'UPLOADED', 'Uploaded'),
        ],
      },
    };
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    expect(ops.queryVars.StoreAssetPlan).toEqual({ app: memberApp().app, platform: 'ANDROID' });
    expect(screen.getByTestId('store-asset-android_icon')).toHaveTextContent('Ready to upload');
    expect(screen.getByTestId('store-asset-android_feature_graphic')).toHaveTextContent('Already in the listing');
    expect(screen.getByTestId('store-asset-android_phone_screenshots')).toHaveTextContent('Needs real images');
    expect(screen.getByTestId('store-asset-android_phone_screenshots')).toHaveTextContent('Real images are needed.');
    expect(screen.getByTestId('store-asset-android_tablet_10_screenshots')).toHaveTextContent('Uploaded');
    expect(screen.getByTestId('store-listing-assets-sync')).toBeEnabled();
  });

  it('asks first, uploads, sends and says so', async () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('iphone_screenshots', 'READY', '5 files')] } };
    mutation('SyncStoreAssets').mockResolvedValue({ data: { syncStoreAssets: { sent: true, send_error: '', items: [] } } });
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="IOS" />);
    press();
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Store assets uploaded and sent to the App Store.'));
    expect(ops.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: `Sync ${memberApp().name} store assets to the App Store?`, confirmLabel: 'Sync store assets' })
    );
    expect(mutation('SyncStoreAssets')).toHaveBeenCalledWith(
      expect.objectContaining({ variables: { app: memberApp().app, platform: 'IOS', send: true } })
    );
  });

  it('warns with the store’s reason when the images were uploaded but not taken', async () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('android_icon', 'READY', '1 file')] } };
    mutation('SyncStoreAssets').mockResolvedValue({ data: { syncStoreAssets: { sent: false, send_error: 'Play refused the icon', items: [] } } });
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() =>
      expect(ops.notify).toHaveBeenCalledWith(
        'Store assets uploaded to the listing, but the store did not take them: Play refused the icon',
        'warning',
        8000
      )
    );
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });

  it('uploads nothing when the person says no', async () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('android_icon', 'READY', '1 file')] } };
    ops.confirm.mockResolvedValue(false);
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('SyncStoreAssets')).not.toHaveBeenCalled();
  });

  it('shows the API error text when the sync fails', async () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('android_icon', 'READY', '1 file')] } };
    mutation('SyncStoreAssets').mockRejectedValue(new Error('Store Listing is missing what Google Play needs: feature graphic.'));
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith(expect.stringContaining('feature graphic')));
    expect(ops.notifySuccess).not.toHaveBeenCalled();
  });

  it('does nothing when the server answers without a result', async () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('android_icon', 'READY', '1 file')] } };
    mutation('SyncStoreAssets').mockResolvedValue({ data: null });
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    press();
    await waitFor(() => expect(mutation('SyncStoreAssets')).toHaveBeenCalled());
    expect(ops.notifySuccess).not.toHaveBeenCalled();
    expect(ops.notify).not.toHaveBeenCalled();
  });

  it('keeps the button off while syncing and when nothing is ready', () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('android_icon', 'READY', '1 file')] } };
    ops.mutLoading.SyncStoreAssets = true;
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    expect(screen.getByTestId('store-listing-assets-sync')).toBeDisabled();
    expect(screen.getByTestId('store-listing-assets-sync')).toHaveTextContent('Syncing…');
  });

  it('says nothing new is left to upload when every set is synced or missing', () => {
    ops.q.StoreAssetPlan = { data: { storeAssetPlan: [item('android_icon', 'SYNCED', 'Already there'), item('android_phone_screenshots', 'MISSING', 'None')] } };
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    expect(screen.getByTestId('store-listing-assets-sync')).toBeDisabled();
    expect(screen.getByText('Nothing new to upload.')).toBeInTheDocument();
  });

  it('shows the error and keeps the button off while the plan loads', () => {
    ops.q.StoreAssetPlan = { error: new Error('Plan unavailable') };
    const { unmount } = renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Plan unavailable');
    expect(screen.queryByText('Nothing new to upload.')).not.toBeInTheDocument();
    unmount();
    ops.q.StoreAssetPlan = { loading: true };
    renderWithProviders(<SyncAssetsCard app={memberApp()} platform="ANDROID" />);
    expect(screen.getByTestId('store-listing-assets-sync')).toBeDisabled();
    expect(screen.queryByText('Nothing new to upload.')).not.toBeInTheDocument();
  });

  it('is on the Store Listing page only once the listing has loaded', () => {
    ops.q = { StoreListing: { loading: true }, StoreAssetPlan: { data: { storeAssetPlan: [] } } };
    const { unmount } = renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    expect(screen.queryByTestId('store-listing-assets-android')).not.toBeInTheDocument();
    unmount();
    ops.q.StoreListing = { data: { storeListing: { locale: 'en-US', name: 'Duncit', promotional_text: '' } } };
    renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    expect(screen.getByTestId('store-listing-assets-android')).toBeInTheDocument();
    expect(screen.getByTestId('store-listing-publish-android')).toBeInTheDocument();
  });
});
