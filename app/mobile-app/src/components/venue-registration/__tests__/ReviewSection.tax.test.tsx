import { screen } from '@testing-library/react-native';
import { blankRegisterVenueValues } from '@duncit/forms/schemas';

import { ReviewSection } from '@/components/venue-registration/ReviewSection';
import { renderWithProviders } from '@/utils/test-utils';

describe('ReviewSection — the GST business type', () => {
  it('names the business type the venue declared', () => {
    renderWithProviders(
      <ReviewSection values={{ ...blankRegisterVenueValues, tax_category: 'HOTEL' }} />,
    );
    expect(screen.getByText('Business type for GST')).toBeTruthy();
    expect(screen.getByText('Hotel')).toBeTruthy();
  });

  it('dashes it while nothing is declared', () => {
    renderWithProviders(<ReviewSection values={blankRegisterVenueValues} />);
    expect(screen.getByText('Business type for GST')).toBeTruthy();
    expect(screen.queryByText('Hotel')).toBeNull();
  });
});
