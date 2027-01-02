import { fireEvent, screen } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';
import {
  blankRegisterVenueValues,
  type RegisterVenueValues,
  type VenueTaxRates,
} from '@duncit/forms/schemas';

import { VenueTaxFields } from '@/components/venue-registration/VenueTaxFields';
import { renderWithProviders } from '@/utils/test-utils';

const rates = { standard_food_gst_pct: 5, specified_premises_gst_pct: 18, tariff_threshold: 7500 };

function Tax({ hasGstin, given }: Readonly<{ hasGstin: boolean; given?: VenueTaxRates | null }>) {
  const { control } = useForm<RegisterVenueValues>({
    defaultValues: { ...blankRegisterVenueValues, has_gstin: hasGstin },
  });
  return <VenueTaxFields control={control} rates={given} />;
}

const pick = (field: string, value: string) => {
  fireEvent.press(screen.getByTestId(`${field}-trigger`));
  fireEvent.press(screen.getByTestId(`${field}-option-${value}`));
};

describe('VenueTaxFields', () => {
  it('offers no GST scheme without a GSTIN, and says no GST is added', () => {
    renderWithProviders(<Tax hasGstin={false} given={rates} />);
    expect(screen.queryByTestId('venue-tax-scheme-trigger')).toBeNull();
    expect(screen.getByText(/Without a GSTIN, no GST is added/)).toBeTruthy();
  });

  it('warns a composition venue that its bills carry no GST', () => {
    renderWithProviders(<Tax hasGstin given={rates} />);
    pick('venue-tax-scheme', 'COMPOSITION');
    expect(screen.getByText(/issued as a bill of supply with no GST/)).toBeTruthy();
  });

  it('asks a hotel for its room rate and names the food GST it leads to', () => {
    renderWithProviders(<Tax hasGstin given={rates} />);
    expect(screen.queryByTestId('field-room_tariff')).toBeNull();
    pick('venue-tax-category', 'HOTEL');
    expect(screen.getByText(/Food is billed at 5% GST/)).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-room_tariff'), '9000');
    expect(screen.getByText(/specified premises is billed at 18% GST/)).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-room_tariff'), '');
    fireEvent(screen.getByTestId('venue-tax-opted-in-switch'), 'valueChange', true);
    expect(screen.getByText(/specified premises is billed at 18% GST/)).toBeTruthy();
  });

  it('states no rate before the config has answered', () => {
    renderWithProviders(<Tax hasGstin />);
    expect(screen.queryByText(/Food is billed at|Until you choose a business type/)).toBeNull();
  });
});
