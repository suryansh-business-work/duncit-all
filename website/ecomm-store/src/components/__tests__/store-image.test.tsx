// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import { StoreImage } from '../StoreImage';

afterEach(cleanup);

const draw = (src: string) => {
  render(<StoreImage src={src} alt="Picture" width={200} height={100} />);
  return screen.getByRole('img', { name: 'Picture' });
};

describe('StoreImage', () => {
  it('lets a pet picture breathe, whole inside its box', () => {
    const image = draw('/store-art/hero-home.webp');
    expect(image.getAttribute('data-lively')).toBe('true');
    expect(getComputedStyle(image).objectFit).toBe('contain');
  });

  it('keeps any other picture still', () => {
    expect(draw('/store-art/product-leash.webp').getAttribute('data-lively')).toBeNull();
  });
});
