import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ProductGallery from '../ProductGallery';

const images = ['https://img/1.jpg', 'https://img/2.jpg'];

const scrollTo = (scrollLeft: number, clientWidth: number) => {
  const rail = screen.getByTestId('product-gallery');
  Object.defineProperty(rail, 'scrollLeft', { configurable: true, value: scrollLeft });
  Object.defineProperty(rail, 'clientWidth', { configurable: true, value: clientWidth });
  fireEvent.scroll(rail);
};

/** The picked dot is the wide one. */
const widths = () =>
  Array.from(screen.getByTestId('product-gallery-dots').children, (dot) => getComputedStyle(dot).width);

describe('ProductGallery', () => {
  it('moves the wide dot with the photo being looked at', () => {
    render(<ProductGallery images={images} alt="Mat" onZoom={vi.fn()} />);
    expect(widths()).toEqual(['20px', '6px']);
    scrollTo(390, 390);
    expect(widths()).toEqual(['6px', '20px']);
    // A rail with no width yet counts as the first photo.
    scrollTo(390, 0);
    expect(widths()).toEqual(['20px', '6px']);
  });

  it('zooms the tapped photo, and draws no dots for a single one', () => {
    const onZoom = vi.fn();
    render(<ProductGallery images={[images[0]]} alt="Mat" onZoom={onZoom} />);
    expect(screen.queryByTestId('product-gallery-dots')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`product-gallery-slide-${images[0]}`));
    expect(onZoom).toHaveBeenCalledWith(0);
  });
});
