import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { PillTabs } from '@/components/PillTabs';
import { renderWithProviders } from '@/utils/test-utils';

const TABS = [
  { key: 'shop', labelKey: 'venueRentals.guest.shopTab' },
  { key: 'rent', labelKey: 'venueRentals.guest.rentTab' },
] as const;

const strip = (ink: boolean, onChange = jest.fn()) => (
  <PillTabs
    underline
    ink={ink}
    tabs={TABS}
    value="shop"
    onChange={onChange}
    ariaLabel="Pod Shop"
    testIDPrefix="shop-tab"
  />
);

const indicatorOf = (testID: string) => {
  const style = StyleSheet.flatten(screen.getByTestId(testID).props.style);
  return style.borderBottomColor ?? style.borderColor;
};

describe('PillTabs, underlined', () => {
  it('draws the ink strip with its own indicator colour and still switches', () => {
    const green = renderWithProviders(strip(false));
    const primary = indicatorOf('shop-tab-shop');
    green.unmount();

    const onChange = jest.fn();
    renderWithProviders(strip(true, onChange));
    expect(indicatorOf('shop-tab-shop')).not.toBe(primary);
    expect(screen.getByTestId('shop-tab-shop').props['aria-selected']).toBe(true);
    fireEvent.press(screen.getByTestId('shop-tab-rent'));
    expect(onChange).toHaveBeenCalledWith('rent');
  });
});
