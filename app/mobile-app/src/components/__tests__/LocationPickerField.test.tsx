import { fireEvent, screen } from '@testing-library/react-native';

import { LocationPickerField } from '@/components/LocationPickerField/LocationPickerField';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useLocations', () => ({ useLocations: () => ({ locations: [] }) }));
jest.mock('@/components/LocationDialog', () => ({ LocationDialog: () => null }));

const copy = {
  label: 'City',
  placeholder: 'Pick a city',
  change: 'Change',
  cityAria: (city: string) => `City: ${city}`,
  clear: 'All cities',
};

const mount = (locationId: string) => {
  const onChange = jest.fn();
  renderWithProviders(
    <LocationPickerField
      locationId={locationId}
      locality=""
      onChange={onChange}
      copy={copy}
      testID="gig"
    />,
  );
  return onChange;
};

describe('LocationPickerField clearing', () => {
  it('clears both the city and its area', () => {
    const onChange = mount('loc1');
    fireEvent.press(screen.getByTestId('gig-clear'));
    expect(onChange).toHaveBeenCalledWith('', '');
  });

  it('offers nothing to clear before a city is picked', () => {
    mount('');
    expect(screen.queryByTestId('gig-clear')).toBeNull();
    expect(screen.getByText('Pick a city')).toBeOnTheScreen();
  });
});
