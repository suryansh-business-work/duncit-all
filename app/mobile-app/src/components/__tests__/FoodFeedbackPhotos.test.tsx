import { fireEvent, screen } from '@testing-library/react-native';

import { FoodFeedbackPhotos } from '@/components/details/venue-food/food-feedback/FoodFeedbackPhotos';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const urls = ['https://i/1.jpg', 'https://i/2.jpg', 'https://i/3.jpg'];

describe('FoodFeedbackPhotos', () => {
  it('adds from the camera or the library below the limit', () => {
    const onAdd = jest.fn();
    renderWithProviders(<FoodFeedbackPhotos images={[]} onAdd={onAdd} />);
    fireEvent.press(screen.getByTestId('food-feedback-take-photo'));
    fireEvent.press(screen.getByTestId('food-feedback-choose-photo'));
    expect(onAdd.mock.calls).toEqual([['camera'], ['library']]);
  });

  it('stops offering more at the limit and removes the one asked for', () => {
    const onRemove = jest.fn();
    renderWithProviders(<FoodFeedbackPhotos images={urls} onAdd={jest.fn()} onRemove={onRemove} />);
    expect(screen.queryByTestId('food-feedback-take-photo')).toBeNull();
    fireEvent.press(screen.getByTestId('food-feedback-photo-remove-2'));
    expect(onRemove).toHaveBeenCalledWith(urls[1]);
  });

  it('only shows the photos of a rating already sent', () => {
    renderWithProviders(<FoodFeedbackPhotos images={urls.slice(0, 1)} />);
    expect(screen.getByTestId('food-feedback-photo-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('food-feedback-photo-remove-1')).toBeNull();
  });

  it('says why the last photo did not go up', () => {
    renderWithProviders(<FoodFeedbackPhotos images={[]} error="Too large" />);
    expect(screen.getByTestId('food-feedback-photo-error')).toHaveTextContent('Too large');
  });
});
