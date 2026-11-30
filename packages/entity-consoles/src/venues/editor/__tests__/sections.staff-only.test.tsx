import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OperationsSection from '../sections/OperationsSection';
import CancellationSection from '../sections/CancellationSection';
import StatusSection from '../sections/StatusSection';
import type { VenueFormValues } from '../types';
import { renderForm } from './harness';
import { sectionCard, venueValues } from './sectionKit';
import { pricingDefaultsMock } from '../../../../__tests__/pricing-defaults';

/** The three sections after the owner's eight — an owner never sets these from registration. */

describe('the staff-only sections', () => {
  it('keeps the hours and booking rules in Operations, without the closed dates, and takes the tags', async () => {
    const user = userEvent.setup();
    const { form } = renderForm<VenueFormValues>(venueValues(), ({ control }) => <OperationsSection control={control} />);
    const section = within(sectionCard('operations', 'How it operates'));

    expect(section.getByRole('textbox', { name: 'Opens at' })).toHaveValue('09:00');
    expect(section.getByText('Booking rules')).toBeInTheDocument();
    // The closed dates moved to Leaves & Holidays, where the owner's form keeps them.
    expect(section.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
    expect(section.queryByText('No holidays added.')).not.toBeInTheDocument();

    await user.type(section.getByRole('combobox', { name: 'Tags' }), 'rooftop{Enter}');
    expect(form().getValues('tags')).toEqual(['rooftop']);
  });

  it('anchors Cancellations and Status and money for the section strip', () => {
    renderForm<VenueFormValues>(venueValues(), ({ control }) => (
      <>
        <CancellationSection control={control} canGovern />
        <StatusSection control={control} canGovern />
      </>
    ));

    const cancellation = within(sectionCard('cancellation', 'Cancellations'));
    expect(cancellation.getByText('Duncit auto-cancellation')).toBeInTheDocument();
    expect(cancellation.getByRole('spinbutton', { name: /Auto-cancel within/ })).toBeEnabled();
    expect(cancellation.getByRole('button', { name: 'Add a refund band' })).toBeEnabled();
    expect(
      within(sectionCard('status', 'Status and money')).getByRole('spinbutton', { name: /Venue share %/ }),
    ).toBeEnabled();
  });

  it("leaves Duncit's auto-cancel terms read-only for a console editor, and the venue's charge bands editable", () => {
    renderForm<VenueFormValues>(venueValues(), ({ control }) => (
      <CancellationSection control={control} canGovern={false} />
    ));
    const cancellation = within(sectionCard('cancellation', 'Cancellations'));

    expect(cancellation.getByRole('spinbutton', { name: /Auto-cancel within/ })).toBeDisabled();
    expect(cancellation.getByRole('button', { name: 'Add a refund band' })).toBeDisabled();
    expect(cancellation.getByText(/set by platform admins and the onboarding desk/)).toBeInTheDocument();
    expect(cancellation.getByRole('button', { name: 'Add a charge band' })).toBeEnabled();
  });

  it("puts the venue's offer pricing switches under its commission, governed the same way", async () => {
    const { form } = renderForm<VenueFormValues>(
      venueValues(),
      ({ control }) => <StatusSection control={control} canGovern={false} />,
      [pricingDefaultsMock()],
    );
    const status = within(sectionCard('status', 'Status and money'));

    expect(await status.findByTestId('venue-editor-pricing-inclusion-switches')).toBeInTheDocument();
    expect(status.getByRole('spinbutton', { name: /Venue commission/ })).toBeDisabled();
    // A new venue follows Finance's default for both: the follow boxes are ticked, and locked here.
    for (const key of ['venue_gst_inclusive', 'venue_commission_inclusive']) {
      const follow = within(screen.getByTestId(`venue-editor-pricing-inclusion-${key}-follow`)).getByRole('checkbox');
      expect(follow).toBeChecked();
      expect(follow).toBeDisabled();
    }
    expect(form().getValues('pricing_inclusion.venue_gst_inclusive.follow')).toBe(true);
  });
});
