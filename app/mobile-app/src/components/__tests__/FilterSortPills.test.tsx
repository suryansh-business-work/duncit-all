import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { FilterSortPills } from '@/components/FilterSortPills';
import { renderWithProviders } from '@/utils/test-utils';

type Props = Parameters<typeof FilterSortPills>[0];

const renderPills = (over: Partial<Props> = {}) => {
  const spies = { onFilter: jest.fn(), onSort: jest.fn() };
  renderWithProviders(<FilterSortPills filterTestID="f" sortTestID="s" {...spies} {...over} />);
  return spies;
};

describe('FilterSortPills', () => {
  it('names both pills and reports each press', () => {
    const spies = renderPills();
    expect(screen.getByTestId('f')).toHaveTextContent(/Filter/);
    expect(screen.getByTestId('s')).toHaveTextContent(/Sort/);

    fireEvent.press(screen.getByTestId('f'));
    expect(spies.onFilter).toHaveBeenCalledTimes(1);
    expect(spies.onSort).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('s'));
    expect(spies.onSort).toHaveBeenCalledTimes(1);
  });

  it('shows the applied count and what follows the pills', () => {
    renderPills({ filterActive: true, filterCount: 3, trailing: <Text>why this order</Text> });
    expect(screen.getByText('3')).toBeOnTheScreen();
    expect(screen.getByText('why this order')).toBeOnTheScreen();
  });
});
