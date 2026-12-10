import { useForm } from 'react-hook-form';
import { fireEvent, screen } from '@testing-library/react-native';

import { PodTermsFields } from '@/components/venue-offer/PodTermsFields';
import type { PodTermsValues } from '@/components/venue-offer/pod-terms';
import { renderWithProviders } from '@/utils/test-utils';

function Harness({ min = '' }: Readonly<{ min?: string }>) {
  const { control, watch } = useForm<PodTermsValues>({
    defaultValues: { ticket_price: '500', min_paid_guests: min },
  });
  return (
    <PodTermsFields
      control={control}
      ticketName="ticket_price"
      minName="min_paid_guests"
      spots={20}
      minValue={watch('min_paid_guests')}
    />
  );
}

describe('PodTermsFields', () => {
  it("starts from the pod's own ticket price, with the minimum's bound and the paid capacity", () => {
    renderWithProviders(<Harness />);
    expect(screen.getByTestId('pod-terms-fields')).toBeOnTheScreen();
    expect(screen.getByText('Ticket price (₹)')).toBeOnTheScreen();
    expect(screen.getByText('What each guest pays.')).toBeOnTheScreen();
    expect(screen.getByTestId('field-ticket_price')).toHaveDisplayValue('500');
    expect(screen.getByText('Your seat does not count. From 1 to 19.')).toBeOnTheScreen();
    expect(screen.getByTestId('min_paid_guests-capacity')).toHaveTextContent(
      'Capacity: 19 paid guests + you',
    );
    expect(screen.queryByTestId('min_paid_guests-rule')).toBeNull();
  });

  it('states the go-ahead rule only once a usable minimum is typed', () => {
    renderWithProviders(<Harness />);
    fireEvent.changeText(screen.getByTestId('field-min_paid_guests'), '25');
    expect(screen.queryByTestId('min_paid_guests-rule')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-min_paid_guests'), '8');
    expect(screen.getByTestId('min_paid_guests-rule')).toHaveTextContent(
      'Pod goes ahead at 8 paid guests. Your seat does not count.',
    );
  });

  it('explains what happens below the minimum behind its ⓘ', () => {
    renderWithProviders(<Harness min="8" />);
    fireEvent.press(screen.getByTestId('min_paid_guests-info'));
    expect(
      screen.getByText(/^If fewer guests have paid by the booking cutoff, the pod is cancelled/),
    ).toBeOnTheScreen();
  });
});
