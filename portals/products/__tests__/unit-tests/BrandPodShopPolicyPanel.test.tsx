import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import BrandPodShopPolicyPanel from '../../src/pages/catalog-brands/pod-shop-policy/BrandPodShopPolicyPanel';
import PodShopGapsAlert from '../../src/pages/catalog-brands/pod-shop-policy/PodShopGapsAlert';
import {
  BRAND_POD_SHOP_POLICY,
  POD_SHOP_DISCLOSURE_GAPS,
  SAVE_BRAND_POD_SHOP_POLICY,
  type BrandPodShopPolicy,
} from '../../src/pages/catalog-brands/pod-shop-policy/queries';
import { renderWithProviders } from '../testkit';

const dialogs = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: (...a: unknown[]) => dialogs.success(...a),
}));

const UNSET: BrandPodShopPolicy = {
  returns_allowed: null,
  return_window_days: null,
  delivery_fee: null,
  free_delivery_min: null,
  commission_returned_on_refund: null,
  customer_care_phone: '',
  customer_care_email: '',
};

const SET: BrandPodShopPolicy = {
  returns_allowed: true,
  return_window_days: 7,
  delivery_fee: 49,
  free_delivery_min: 499,
  commission_returned_on_refund: false,
  customer_care_phone: '9876543210',
  customer_care_email: 'care@acme.example',
};

const policyResult = (policy: BrandPodShopPolicy) => ({ __typename: 'BrandPodShopPolicy', ...policy });

const policyMock = (policy: BrandPodShopPolicy): MockedResponse => ({
  request: { query: BRAND_POD_SHOP_POLICY, variables: { brandId: 'b1' } },
  result: { data: { brandPodShopPolicy: policyResult(policy) } },
  maxUsageCount: 3,
});

const gapsMock = (brandId: string | null, gaps: { code: string; count: number }[]): MockedResponse => ({
  request: { query: POD_SHOP_DISCLOSURE_GAPS, variables: { brandId } },
  result: { data: { podShopDisclosureGaps: gaps.map((gap) => ({ __typename: 'PodShopGap', ...gap })) } },
  maxUsageCount: 3,
});

const renderPanel = (mocks: MockedResponse[]) =>
  renderWithProviders(<BrandPodShopPolicyPanel brandId="b1" />, { mocks });

const field = (name: RegExp) => screen.getByRole('textbox', { name });

beforeEach(() => dialogs.success.mockReset());

describe('BrandPodShopPolicyPanel', () => {
  it('shows a brand with nothing set as not set, with the window box disabled', async () => {
    renderPanel([policyMock(UNSET), gapsMock('b1', [])]);
    expect(await screen.findByRole('combobox', { name: /^Returns/ })).toHaveTextContent('Not set');
    expect(field(/Return window/)).toBeDisabled();
    expect(field(/Delivery fee/)).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('saves a stored policy back with what the admin changed, and says so', async () => {
    renderPanel([
      policyMock(SET),
      gapsMock('b1', []),
      {
        request: {
          query: SAVE_BRAND_POD_SHOP_POLICY,
          variables: { brandId: 'b1', input: { ...SET, return_window_days: 10, delivery_fee: null } },
        },
        result: { data: { saveBrandPodShopPolicy: policyResult({ ...SET, return_window_days: 10, delivery_fee: null }) } },
      },
    ]);
    fireEvent.change(await screen.findByRole('textbox', { name: /Return window/ }), { target: { value: '10' } });
    fireEvent.change(field(/Delivery fee/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Pod Shop rules' }));
    await waitFor(() => expect(dialogs.success).toHaveBeenCalledWith('Pod Shop rules saved'));
  });

  it('clears the window when the admin turns returns off', async () => {
    renderPanel([
      policyMock(SET),
      gapsMock('b1', []),
      {
        request: {
          query: SAVE_BRAND_POD_SHOP_POLICY,
          variables: { brandId: 'b1', input: { ...SET, returns_allowed: false, return_window_days: null } },
        },
        result: { data: { saveBrandPodShopPolicy: policyResult({ ...SET, returns_allowed: false, return_window_days: null }) } },
      },
    ]);
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: /^Returns/ }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'No returns' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Pod Shop rules' }));
    await waitFor(() => expect(dialogs.success).toHaveBeenCalledTimes(1));
  });

  it('does not send an invalid window', async () => {
    renderPanel([policyMock(SET), gapsMock('b1', [])]);
    fireEvent.change(await screen.findByRole('textbox', { name: /Return window/ }), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Pod Shop rules' }));
    expect(await screen.findByText('Enter a whole number of days from 1 to 30')).toBeInTheDocument();
    expect(dialogs.success).not.toHaveBeenCalled();
  });

  it('shows why a save failed, and lets the admin dismiss it', async () => {
    renderPanel([
      policyMock(SET),
      gapsMock('b1', []),
      { request: { query: SAVE_BRAND_POD_SHOP_POLICY, variables: { brandId: 'b1', input: SET } }, error: new Error('Brand not found') },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Save Pod Shop rules' }));
    const alert = await screen.findByText('Brand not found');
    expect(dialogs.success).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    await waitFor(() => expect(alert).not.toBeInTheDocument());
  });

  it('shows why the rules could not be loaded, and offers no form to overwrite them with', async () => {
    renderPanel([
      { request: { query: BRAND_POD_SHOP_POLICY, variables: { brandId: 'b1' } }, error: new Error('Not allowed') },
      gapsMock('b1', []),
    ]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save Pod Shop rules' })).not.toBeInTheDocument();
  });
});

describe('PodShopGapsAlert', () => {
  it('lists what a brand still has to record, and where to record it', async () => {
    renderWithProviders(<PodShopGapsAlert brandId="b1" />, {
      mocks: [gapsMock('b1', [{ code: 'SELLER_ADDRESS', count: 1 }, { code: 'COUNTRY_OF_ORIGIN', count: 3 }])],
    });
    expect(await screen.findByText('Seller’s registered address')).toBeInTheDocument();
    expect(screen.getByText('Country of origin — missing on 3 product(s)')).toBeInTheDocument();
    expect(screen.getByText(/under Brand details/)).toBeInTheDocument();
  });

  it('points to the Legal portal for Duncit’s own products and keeps an unknown code readable', async () => {
    renderWithProviders(<PodShopGapsAlert />, {
      mocks: [gapsMock(null, [{ code: 'GRIEVANCE_OFFICER', count: 1 }, { code: 'NEW_CODE', count: 1 }])],
    });
    expect(await screen.findByText('Grievance Officer — publish one in the Legal portal')).toBeInTheDocument();
    expect(screen.getByText('NEW_CODE')).toBeInTheDocument();
    expect(screen.getByText(/set in the Legal portal/)).toBeInTheDocument();
  });

  it('says when the check itself failed', async () => {
    renderWithProviders(<PodShopGapsAlert />, {
      mocks: [{ request: { query: POD_SHOP_DISCLOSURE_GAPS, variables: { brandId: null } }, error: new Error('Server unavailable') }],
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');
  });
});
