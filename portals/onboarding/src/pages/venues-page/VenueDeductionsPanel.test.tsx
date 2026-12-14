import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import VenueDeductionsPanel from './VenueDeductionsPanel';

const commissionInput = () => screen.getByLabelText('Venue commission percentage');
const saveButton = () => screen.getByRole('button', { name: 'Save deductions' });

const venue = { id: 'v1', venue_name: 'The Loft', venue_commission_override: null, venue_share_pct: 70 };

describe('VenueDeductionsPanel', () => {
  it('opens empty on the finance default, and only offers Save once a number is typed', () => {
    const onSaveDeductions = vi.fn();
    render(
      <VenueDeductionsPanel
        active={venue}
        onSaveDeductions={onSaveDeductions}
        saving={false}
        defaultCommissionPct={15}
      />,
    );
    expect(screen.getByText(/Defaults to the 15% set in Finance/)).toBeInTheDocument();
    expect(commissionInput()).toHaveValue(null);
    expect(commissionInput()).toHaveAttribute('placeholder', '15');
    expect(commissionInput()).not.toBeRequired();
    expect(saveButton()).toBeDisabled();

    fireEvent.change(commissionInput(), { target: { value: '20' } });
    expect(saveButton()).toBeEnabled();
    fireEvent.click(saveButton());
    expect(onSaveDeductions).toHaveBeenCalledWith(70, 20);
  });

  it('saves an emptied field as null, so the venue follows the default again', () => {
    const onSaveDeductions = vi.fn();
    render(
      <VenueDeductionsPanel
        active={{ ...venue, venue_commission_override: 9 }}
        onSaveDeductions={onSaveDeductions}
        saving={false}
        defaultCommissionPct={15}
      />,
    );
    fireEvent.change(commissionInput(), { target: { value: '' } });
    fireEvent.click(saveButton());
    expect(onSaveDeductions).toHaveBeenCalledWith(70, null);
  });

  it('starts from the venue’s own override when it has one', () => {
    const onSaveDeductions = vi.fn();
    render(
      <VenueDeductionsPanel
        active={{ id: 'v2', venue_commission_override: 12 }}
        onSaveDeductions={onSaveDeductions}
        saving={false}
        defaultCommissionPct={15}
      />,
    );
    expect(commissionInput()).toHaveValue(12);
    fireEvent.change(commissionInput(), { target: { value: '0' } });
    fireEvent.click(saveButton());
    // No share on record: the venue keeps a 0 share.
    expect(onSaveDeductions).toHaveBeenCalledWith(0, 0);
  });

  it('refuses anything that is not a number from 0 to 100', () => {
    render(
      <VenueDeductionsPanel active={venue} onSaveDeductions={vi.fn()} saving={false} defaultCommissionPct={15} />,
    );
    const hint = 'Enter a number between 0 and 100.';
    for (const bad of ['150', '-1']) {
      fireEvent.change(commissionInput(), { target: { value: bad } });
      expect(screen.getByText(hint)).toBeInTheDocument();
      expect(saveButton()).toBeDisabled();
    }
    fireEvent.change(commissionInput(), { target: { value: '18' } });
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });

  // The finance default arrives with its query and only fills the placeholder.
  it('shows the finance default once it arrives, and keeps the reviewer’s edit across a refresh', () => {
    const props = { onSaveDeductions: vi.fn(), saving: false };
    const { rerender } = render(<VenueDeductionsPanel active={venue} {...props} />);
    expect(screen.getByText(/Defaults to the —% set in Finance/)).toBeInTheDocument();
    expect(commissionInput()).toHaveValue(null);

    rerender(<VenueDeductionsPanel active={venue} {...props} defaultCommissionPct={15} />);
    expect(commissionInput()).toHaveAttribute('placeholder', '15');

    fireEvent.change(commissionInput(), { target: { value: '22' } });
    rerender(<VenueDeductionsPanel active={{ ...venue }} {...props} defaultCommissionPct={15} />);
    expect(commissionInput()).toHaveValue(22);
  });

  // Edited in the Venues console; the reviewer only reads them beside the commission.
  it("shows the venue's offer pricing switches read-only, a set one and a followed one", () => {
    render(
      <VenueDeductionsPanel
        active={{ ...venue, venue_gst_inclusive: false, venue_commission_inclusive: null }}
        onSaveDeductions={vi.fn()}
        saving={false}
        defaultCommissionPct={15}
      />,
    );
    expect(screen.getByTestId('venue-pricing-inclusion-line')).toHaveTextContent(
      'Venue offer pricing — Venue GST: Added on top · Duncit commission: Follows Duncit’s default',
    );
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  // The review dialog keeps its content mounted while it closes, with no venue.
  it('survives the dialog closing on it, and reseeds the next venue', () => {
    const props = { onSaveDeductions: vi.fn(), saving: false, defaultCommissionPct: 15 };
    const { rerender } = render(<VenueDeductionsPanel active={venue} {...props} />);
    fireEvent.change(commissionInput(), { target: { value: '30' } });

    rerender(<VenueDeductionsPanel active={null} {...props} />);
    expect(screen.getByText('Venue deductions')).toBeInTheDocument();
    // With no venue, both switches read as following the default rather than failing.
    expect(screen.getByTestId('venue-pricing-inclusion-line')).toHaveTextContent('Venue GST: Follows Duncit’s default');

    rerender(<VenueDeductionsPanel active={{ ...venue, venue_commission_override: 9 }} {...props} />);
    expect(commissionInput()).toHaveValue(9);
  });
});
