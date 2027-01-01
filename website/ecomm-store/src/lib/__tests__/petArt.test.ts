import { describe, expect, it } from 'vitest';

import { isPetArt } from '../petArt';

describe('isPetArt', () => {
  it.each(['/store-art/hero-home.webp', '/store-art/dogs.webp', 'https://cdn.test/store-art/cats.webp?w=600', '/store-art/circle-toys.webp', '/store-art/icon-cat.webp'])(
    'knows %s shows a pet',
    (src) => expect(isPetArt(src)).toBe(true),
  );

  it.each(['', '/store-art/product-leash.webp', '/store-art/circle-dog-food.webp', '/store-art/icon-care.svg', 'https://cdn.test/uploads/dogs.webp'])(
    'leaves %s still',
    (src) => expect(isPetArt(src)).toBe(false),
  );
});
