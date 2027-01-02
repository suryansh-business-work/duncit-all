/**
 * The photos around a dish: what a guest attached to their feedback, and the
 * thumbnails an owner keeps or removes while editing the dish.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FoodFeedbackBody from '../src/FoodFeedbackBody';
import FoodDishPhotos from '../src/menu/fields/FoodDishPhotos';

// The picker is not opened here; the real dialog keeps its tab in the URL and needs a router.
vi.mock('@duncit/media-picker', async (orig) => ({ ...(await orig<object>()), MediaPickerDialog: () => null }));

const PHOTOS = ['https://img.test/one.jpg', 'https://img.test/two.jpg'];

describe('a guest’s food feedback', () => {
  it('shows the stars, the words and each photo as a link to the full picture', () => {
    render(<FoodFeedbackBody feedback={{ rating: 4, comment: 'Served hot', images: PHOTOS }} />);
    expect(screen.getByRole('img', { name: '4 out of 5 stars' })).toBeInTheDocument();
    expect(screen.getByText('Served hot')).toBeInTheDocument();
    const second = screen.getByRole('link', { name: 'Open feedback photo 2 in a new tab' });
    expect(second).toHaveAttribute('href', PHOTOS[1]);
    expect(second).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('img', { name: 'Feedback photo 1' })).toHaveAttribute('src', PHOTOS[0]);
  });

  it('draws only the stars when the guest wrote and attached nothing', () => {
    render(<FoodFeedbackBody feedback={{ rating: 2, comment: '', images: [] }} />);
    expect(screen.getByRole('img', { name: '2 out of 5 stars' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});

describe('a dish’s photos', () => {
  it('removes just the photo whose button was pressed', () => {
    const onChange = vi.fn();
    render(<FoodDishPhotos images={PHOTOS} limit={4} dishName="Paneer Tikka" surface="PORTALS" onChange={onChange} />);
    expect(screen.getAllByRole('img').map((image) => image.getAttribute('src'))).toEqual(PHOTOS);
    fireEvent.click(screen.getAllByRole('button', { name: /remove/i })[0]);
    expect(onChange).toHaveBeenCalledWith([PHOTOS[1]]);
  });
});
