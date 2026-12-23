import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { crmApp, memberApp, mobilePlatform } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
// The uploader belongs to @duncit/media-picker; these stand-ins hand the form a
// finished upload so the page's own validation and tab routing are what runs.
vi.mock('@duncit/media-picker', async (io) => ({
  ...(await io<typeof import('@duncit/media-picker')>()),
  AttachmentUploadField: (p: { label: string; value: string[]; onChange: (v: string[]) => void }) => (
    <div>
      <span>{`${p.label}: ${p.value.length}`}</span>
      <button type="button" onClick={() => p.onChange([...p.value, `https://img.example.test/${p.value.length}.png`])}>
        {`add ${p.label}`}
      </button>
    </div>
  ),
  SingleImageUploadField: (p: { label: string; value: string; onChange: (v: string) => void }) => (
    <button type="button" onClick={() => p.onChange('https://img.example.test/single.png')}>
      {`set ${p.label}`}
    </button>
  ),
}));

import StoreListingPage from '../../src/pages/app-builds/store-listing';

const listing = (over: Record<string, unknown> = {}) => ({
  locale: 'en-US',
  name: 'Duncit',
  subtitle: '',
  short_description: 'Meet people, do things',
  description: 'A long description',
  keywords: '',
  whats_new: '',
  promotional_text: '',
  copyright: '2026 Duncit',
  primary_category: 'SOCIAL_NETWORKING',
  privacy_policy_url: 'https://example.test/privacy',
  support_url: 'https://example.test/support',
  marketing_url: '',
  contact_email: 'ops@example.test',
  contact_phone: '+10000000000',
  review_first_name: 'Ops',
  review_last_name: 'Team',
  demo_account_name: '',
  has_demo_password: false,
  demo_account_required: false,
  review_notes: '',
  iphone_screenshots: ['https://img.example.test/a.png'],
  ipad_screenshots: ['https://img.example.test/b.png'],
  android_phone_screenshots: ['https://img.example.test/c.png', 'https://img.example.test/d.png'],
  android_tablet_7_screenshots: [],
  android_tablet_10_screenshots: [],
  website_screenshots: [],
  android_feature_graphic: 'https://img.example.test/f.png',
  android_icon: 'https://img.example.test/i.png',
  updated_by: 'ops@example.test',
  updated_at: '2026-01-01T10:00:00.000Z',
  ...over,
});

const seed = (over: Record<string, unknown> = {}, categories = ['SOCIAL_NETWORKING', 'LIFESTYLE']) => {
  ops.q = {
    StoreListing: { data: { storeListing: listing(over) } },
    AppStoreCategories: { data: { appStoreCategories: categories } },
  };
};

beforeEach(() => {
  resetOps();
  seed();
});

const save = () => fireEvent.click(screen.getByTestId('store-listing-save'));
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

describe('Store listing page', () => {
  it('shows the saved listing and who saved it', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    expect(await screen.findByLabelText(/^App name/)).toHaveValue('Duncit');
    expect(screen.getByTestId('store-listing-last-saved')).toHaveTextContent('Last saved by ops@example.test');
  });

  it('saves the whole listing and reports success', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    fireEvent.change(await screen.findByLabelText(/^App name/), { target: { value: 'Duncit Social' } });
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    const input = mutation('UpdateStoreListing').mock.calls[0][0].variables.input;
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables).toMatchObject({ app: 'DUNCIT', platform: 'IOS' });
    expect(input).toMatchObject({ name: 'Duncit Social', primary_category: 'SOCIAL_NETWORKING' });
    expect(input).not.toHaveProperty('website_screenshots');
    expect(input).not.toHaveProperty('updated_by');
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Store listing saved.'));
  });

  it('sends the promotional text and refuses more than Apple allows', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    const field = await screen.findByLabelText(/^Promotional text/);
    fireEvent.change(field, { target: { value: 'x'.repeat(171) } });
    save();
    expect(await screen.findByText('At most 170 characters.')).toBeInTheDocument();
    expect(mutation('UpdateStoreListing')).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'New pods every week' } });
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables.input).toMatchObject({ promotional_text: 'New pods every week' });
  });

  it('reports a failed save', async () => {
    ops.mut.UpdateStoreListing = vi.fn().mockRejectedValue(new Error('apple said no'));
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    save();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalled());
    expect(String(ops.notifyError.mock.calls[0][0])).toContain('apple said no');
  });

  it('refuses a URL in the copyright line and a too-long name', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    fireEvent.change(await screen.findByLabelText(/^App name/), { target: { value: 'x'.repeat(31) } });
    fireEvent.change(screen.getByLabelText(/^Copyright/), { target: { value: 'duncit.com' } });
    save();
    expect(await screen.findByText(/Apple refuses a URL/)).toBeInTheDocument();
    expect(screen.getByText('At most 30 characters.')).toBeInTheDocument();
    expect(mutation('UpdateStoreListing')).not.toHaveBeenCalled();
  });

  it('jumps to the Review tab when the only invalid field lives there', async () => {
    seed({ contact_email: 'not-an-email' });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    save();
    expect(await screen.findByTestId('store-listing-review')).toBeInTheDocument();
    expect(screen.getByText('Must be an email address.')).toBeInTheDocument();
  });

  it('asks for the review phone as +<country code><number> and sends it as typed', async () => {
    seed({ contact_phone: '98765 43210' });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    save();
    expect(await screen.findByText(/Write it as \+<country code><number>/)).toBeInTheDocument();
    expect(mutation('UpdateStoreListing')).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Contact phone/), { target: { value: '+919876543210' } });
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables.input).toMatchObject({ contact_phone: '+919876543210' });
  });

  it('lets Google Play leave the review phone blank but not malformed', async () => {
    seed({ contact_phone: '' });
    const { unmount } = renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    await screen.findByLabelText(/^App name/);
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalledTimes(1));
    unmount();
    seed({ contact_phone: '12345' });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    await screen.findByLabelText(/^App name/);
    save();
    expect(await screen.findByText(/Write it as \+<country code><number>/)).toBeInTheDocument();
    expect(mutation('UpdateStoreListing')).toHaveBeenCalledTimes(1);
  });

  it('requires demo credentials only when App Review needs an account', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    tab('Review & contact');
    fireEvent.click(await screen.findByTestId('store-listing-demo-account-required'));
    save();
    expect((await screen.findAllByText('Required.')).length).toBeGreaterThanOrEqual(2);
    expect(mutation('UpdateStoreListing')).not.toHaveBeenCalled();
    fireEvent.change(screen.getAllByLabelText(/^Demo account/)[0], { target: { value: 'demo@example.test' } });
    fireEvent.change(screen.getByLabelText(/^Demo account password/), { target: { value: 'not-a-real-password' } });
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables.input).toMatchObject({
      demo_account_required: true,
      demo_account_name: 'demo@example.test',
    });
  });

  it('asks for no password when one is saved, and sends it blank so it is kept', async () => {
    seed({ demo_account_required: true, demo_account_name: 'demo@example.test', has_demo_password: true });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    tab('Review & contact');
    expect(await screen.findByText('A password is saved and is never shown. Leave this blank to keep it.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Demo account password/)).toHaveValue('');
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables.input).toMatchObject({
      demo_account_name: 'demo@example.test',
      demo_account_password: '',
    });
  });

  it('enforces the minimum screenshots and takes new uploads', async () => {
    seed({ android_phone_screenshots: ['https://img.example.test/c.png'], android_icon: '' });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    await screen.findByLabelText(/^App name/);
    save();
    expect(await screen.findByTestId('store-listing-screenshots')).toBeInTheDocument();
    expect(screen.getByText('At least 2 images.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'add Android phone screenshots' }));
    expect(await screen.findByText('Android phone screenshots: 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'set App icon' }));
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables.input.android_icon).toBe(
      'https://img.example.test/single.png',
    );
  });

  it('falls back to a free-text category when Apple categories cannot be loaded', async () => {
    seed({}, []);
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    expect(await screen.findByText(/Connect App Store Connect under Environment Variables/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Primary category/)).toHaveValue('SOCIAL_NETWORKING');
  });

  it('shows the one-time checklist tab', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    tab('One-time setup');
    expect(await screen.findByTestId('store-listing-checklist-apple')).toBeInTheDocument();
    expect(screen.queryByTestId('store-listing-checklist-play')).not.toBeInTheDocument();
  });

  it('shows load errors for the listing and for the categories', async () => {
    ops.q = {
      StoreListing: { error: new Error('listing unreadable') },
      AppStoreCategories: { error: new Error('categories unreadable') },
    };
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    expect(await screen.findByText(/listing unreadable/)).toBeInTheDocument();
    expect(screen.getByText(/categories unreadable/)).toBeInTheDocument();
    expect(screen.queryByTestId('store-listing-form')).not.toBeInTheDocument();
  });

  it('asks Google Play’s fields only on Android, and shows its own checklist', async () => {
    seed({ copyright: '', primary_category: '', privacy_policy_url: '', support_url: '', contact_phone: '', review_first_name: '', review_last_name: '', iphone_screenshots: [], ipad_screenshots: [], demo_account_required: true });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    await screen.findByLabelText(/^App name/);
    expect(screen.queryByLabelText(/^Copyright/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Short description/)).toBeInTheDocument();
    tab('Review & contact');
    expect(screen.queryByTestId('store-listing-demo-account-required')).not.toBeInTheDocument();
    tab('One-time setup');
    expect(await screen.findByTestId('store-listing-checklist-play')).toBeInTheDocument();
    save();
    await waitFor(() => expect(mutation('UpdateStoreListing')).toHaveBeenCalled());
    expect(mutation('UpdateStoreListing').mock.calls[0][0].variables).toMatchObject({ app: 'DUNCIT', platform: 'ANDROID' });
  });

  it('names the private application’s listing and distribution, and asks for no iPad screenshots', async () => {
    seed({ iphone_screenshots: [], ipad_screenshots: [] });
    renderWithProviders(<StoreListingPage app={crmApp()} platform="IOS" />);
    expect(await screen.findByText('Duncit CRM · Apple custom app')).toBeInTheDocument();
    tab('Screenshots');
    expect(await screen.findByText('iPhone screenshots: 0')).toBeInTheDocument();
    expect(screen.queryByText(/iPad/)).not.toBeInTheDocument();
  });

  it('asks an application that runs on iPad for its own iPad set', async () => {
    seed({ ipad_screenshots: [] });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    save();
    expect(await screen.findByText('iPad screenshots: 0')).toBeInTheDocument();
    expect(screen.getByText('At least 1 images.')).toBeInTheDocument();
    expect(mutation('UpdateStoreListing')).not.toHaveBeenCalled();
  });

  it('says what was last sent to the store, and nothing when nothing was', async () => {
    const { unmount } = renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    expect(await screen.findByTestId('store-listing-synced')).toHaveTextContent('1.1.0 (DUN-BLD-1)');
    unmount();
    renderWithProviders(<StoreListingPage app={memberApp({ android: mobilePlatform({ latest_release: null }) })} platform="ANDROID" />);
    await screen.findByLabelText(/^App name/);
    expect(screen.queryByTestId('store-listing-synced')).not.toBeInTheDocument();
  });

  it('says there are unsaved changes, and previews them', async () => {
    renderWithProviders(<StoreListingPage app={memberApp()} platform="ANDROID" />);
    expect(screen.queryByTestId('store-listing-unsaved')).not.toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText(/^App name/), { target: { value: 'Duncit Next' } });
    expect(await screen.findByTestId('store-listing-unsaved')).toBeInTheDocument();
    tab('Preview');
    const preview = await screen.findByTestId('store-listing-preview');
    expect(preview).toHaveTextContent('Duncit Next');
    expect(preview).toHaveTextContent('Meet people, do things');
    expect(screen.getByAltText('Screenshot 2')).toHaveAttribute('src', 'https://img.example.test/d.png');
  });

  it('previews the App Store’s own line and screenshots, and a listing with no name yet', async () => {
    seed({ name: '', subtitle: 'Real people' });
    renderWithProviders(<StoreListingPage app={memberApp()} platform="IOS" />);
    await screen.findByLabelText(/^App name/);
    tab('Preview');
    const preview = await screen.findByTestId('store-listing-preview');
    expect(preview).toHaveTextContent('None');
    expect(preview).toHaveTextContent('Real people');
    expect(screen.getByAltText('Screenshot 1')).toHaveAttribute('src', 'https://img.example.test/a.png');
  });
});
