import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import SettingsPage from '../../src/pages/settings/SettingsPage';
import type { StoreSettings } from '../../src/pages/settings/queries';
import { renderConsole } from './harness';

const SETTINGS: StoreSettings = {
  store_enabled: true,
  store_name: 'Duncit Pets',
  tagline: '',
  logo_url: '',
  favicon_url: '',
  support_email: '',
  support_phone: '',
  whatsapp_number: '',
  announcement_enabled: false,
  announcement_text: '',
  announcement_link: '',
  home_greeting: '',
  ga_measurement_id: 'G-ABC1234567',
  meta_pixel_id: '',
  nav_links: [],
  footer_links: [],
  pet_pod_clubs: [],
  guest_checkout_enabled: true,
  razorpay_account: '',
  cod_enabled: false,
  cod_fee: 40,
  cod_min_order: 0,
  cod_max_order: 0,
  cod_requires_otp: false,
  cod_blocked_pincodes: [],
  prepaid_discount_pct: 5,
  min_order_value: 0,
  free_shipping_above: 0,
  flat_shipping_fee: 0,
  max_qty_per_line: 5,
  returns_enabled: false,
  return_window_days: 7,
  return_reasons: [],
  cancel_reasons: [],
  restock_on_cancel: true,
  autoship_enabled: false,
  autoship_discount_pct: 0,
  autoship_frequencies: [],
  seo_title: '',
  seo_description: '',
  og_image_url: '',
  shipping_policy_html: '',
  returns_policy_html: '',
  terms_html: '',
  about_html: '',
  social_links: [],
  payment_badges: [],
  updated_at: '2027-01-01T00:00:00.000Z',
};

const openAt = (tab: string) =>
  renderConsole(
    <SettingsPage />,
    {
      StoreAdminSettings: { storeAdminSettings: SETTINGS },
      StoreSaveSettings: { storeSaveSettings: SETTINGS },
      StoreAdminRazorpayAccounts: { storeAdminRazorpayAccounts: [] },
    },
    `/settings?selectedtab=${tab}`,
  );

describe('the store settings page', () => {
  it('says what each general field is for', async () => {
    openAt('general');
    expect(await screen.findByText('ecommPortal.settings.storeNameAbout')).toBeTruthy();
    for (const key of ['tagline', 'logo', 'favicon', 'supportEmail', 'supportPhone', 'whatsapp']) {
      expect(screen.getByText(`ecommPortal.settings.${key}About`)).toBeTruthy();
    }
  });

  it('explains the order limit and cash on delivery, and saves a change to them', async () => {
    const view = openAt('checkout');
    expect(await screen.findByText('ecommPortal.settings.maxQtyAbout')).toBeTruthy();
    expect(screen.getByText('ecommPortal.settings.codEnabledAbout')).toBeTruthy();
    expect(screen.getByText('ecommPortal.settings.codFeeAbout')).toBeTruthy();
    expect(screen.getByTestId('settings-razorpay-none')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('ecommPortal.settings.codEnabled'));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(view.asked('StoreSaveSettings')).toHaveLength(1));
    expect(view.asked('StoreSaveSettings')[0].input).toMatchObject({
      cod_enabled: true,
      cod_fee: 40,
      max_qty_per_line: 5,
    });
  });

  it('says what switching returns on does', async () => {
    openAt('returns');
    expect(await screen.findByText('ecommPortal.settings.returnsEnabledAbout')).toBeTruthy();
  });

  it('opens the analytics tags on their own tab with the saved IDs', async () => {
    openAt('analytics');
    expect(await screen.findByText('ecommPortal.settings.analyticsConsent')).toBeTruthy();
    const ga = screen.getByLabelText(/ecommPortal\.settings\.gaId/) as HTMLInputElement;
    expect(ga.value).toBe('G-ABC1234567');
    expect(screen.getByRole('tab', { name: 'ecommPortal.settings.tabAnalytics' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});
