import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderForm } from '../../../src/venues/editor/__tests__/harness';
import PayoutSection from '../../../src/venues/editor/sections/PayoutSection';
import { blankVenueValues, type VenueFormValues } from '../../../src/venues/editor/types';

vi.mock('@duncit/verification/mui', () => ({
  RecordBankCheck: ({ source, recordId }: { source: string; recordId: string }) => <div data-testid="record-check">{`${source}:${recordId}`}</div>,
}));

const mount = (venueId?: string) =>
  renderForm<VenueFormValues>(blankVenueValues, ({ control }) => <PayoutSection control={control} venueId={venueId} />);

describe('Venue PayoutSection', () => {
  it('offers the ₹1 check of the saved account once the venue exists', () => {
    mount('v1');
    expect(screen.getByTestId('record-check')).toHaveTextContent('VENUE:v1');
  });

  it('offers no check while the venue is still being added', () => {
    mount();
    expect(screen.queryByTestId('record-check')).not.toBeInTheDocument();
  });
});
