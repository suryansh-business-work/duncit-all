import { fireEvent, screen } from '@testing-library/react-native';

import { Stars } from '@/components/details/ProductReviews/Stars';
import { renderWithProviders } from '@/utils/test-utils';

describe('Stars', () => {
  it.each([
    [26, 9],
    [36, 8],
  ])('gives a %ipt star a touch target of at least 44', (size, reach) => {
    const onChange = jest.fn();
    renderWithProviders(<Stars value={0} size={size} onChange={onChange} />);
    const star = screen.getByTestId('star-3');
    expect(star.props.hitSlop).toEqual({ top: reach, bottom: reach, left: 1, right: 1 });
    expect(size + reach * 2).toBeGreaterThanOrEqual(44);
    fireEvent.press(star);
    expect(onChange).toHaveBeenCalledWith(3);
  });
});
