import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { PricingInclusionFormValues } from '@duncit/utils';
import PricingInclusionSection from '../../src/shared/PricingInclusionSection';
import { renderForm } from '../../src/venues/editor/__tests__/harness';
import { BOTH_INCLUDED, pricingDefaultsMock } from '../pricing-defaults';

/**
 * The venue-offer pricing switches beside a venue's or a host's commission in
 * the console editors: they wait for Finance's defaults, write into the
 * record form's `pricing_inclusion`, and lock for anyone who cannot govern.
 */
interface Values {
  pricing_inclusion: PricingInclusionFormValues;
}

// GST follows Finance's default; the commission is set on top.
const stored: Values = {
  pricing_inclusion: {
    venue_gst_inclusive: { follow: true, included: true },
    venue_commission_inclusive: { follow: false, included: false },
  },
};

const renderSection = (canGovern: boolean, level: 'VENUE' | 'HOST', mocks = [pricingDefaultsMock()]) =>
  renderForm<Values>(
    stored,
    ({ control }) => <PricingInclusionSection control={control} level={level} canGovern={canGovern} idPrefix="test-pricing" />,
    mocks,
  );

const sw = (key: string, part: 'switch' | 'follow') =>
  within(screen.getByTestId(`test-pricing-${key}-${part}`)).getByRole(part === 'switch' ? 'switch' : 'checkbox');

describe('PricingInclusionSection', () => {
  it("draws both switches once Finance's defaults are in, and moves the record form's values", async () => {
    const { form } = renderSection(true, 'VENUE');

    expect(await screen.findByTestId('test-pricing-switches')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Venue offer pricing' })).toBeInTheDocument();
    expect(screen.getByText(/Whether prices offered for this venue/)).toBeInTheDocument();
    expect(screen.getByText(/Changes apply to new offers/)).toBeInTheDocument();
    // GST follows the default (inside the price): shown on, and locked while it follows.
    expect(sw('venue_gst_inclusive', 'switch')).toBeChecked();
    expect(sw('venue_gst_inclusive', 'switch')).toBeDisabled();

    fireEvent.click(sw('venue_gst_inclusive', 'follow'));
    expect(form().getValues('pricing_inclusion.venue_gst_inclusive.follow')).toBe(false);
    fireEvent.click(sw('venue_commission_inclusive', 'switch'));
    expect(form().getValues('pricing_inclusion.venue_commission_inclusive.included')).toBe(true);
  });

  it("offers a host the venue's setting to follow", async () => {
    renderSection(true, 'HOST', [pricingDefaultsMock(BOTH_INCLUDED)]);

    expect(await screen.findByTestId('test-pricing-switches')).toBeInTheDocument();
    expect(screen.getByText(/Whether the prices this host offers venues/)).toBeInTheDocument();
    expect(screen.getAllByText(/Follow the venue’s setting/)).toHaveLength(2);
  });

  it('shows the switches to an editor who cannot govern, but will not let them move', async () => {
    renderSection(false, 'VENUE');

    expect(await screen.findByTestId('test-pricing-switches')).toBeInTheDocument();
    expect(sw('venue_commission_inclusive', 'switch')).toBeDisabled();
    expect(sw('venue_gst_inclusive', 'follow')).toBeDisabled();
  });

  it("says the settings could not be read when Finance's defaults fail, instead of guessing them", async () => {
    renderSection(true, 'VENUE', [pricingDefaultsMock(BOTH_INCLUDED, new Error('offline'))]);

    expect(await screen.findByText('Could not load the pricing settings. Please try again.')).toBeInTheDocument();
    expect(screen.queryByTestId('test-pricing-switches')).not.toBeInTheDocument();
  });
});
