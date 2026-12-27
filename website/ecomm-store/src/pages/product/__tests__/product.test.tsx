// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { SETTINGS, card, cartLine, cartOf, cards, product, variant } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import type { StoreProduct } from '../../../graphql/product';
import { splitFacts } from '../productFacts';

setUpStoreApp();

const BASE: Answers = { EcommStoreRecordView: { storeRecordView: true }, EcommStoreRelated: { storeRelatedProducts: [] }, EcommStoreProductReviews: { storeProductReviews: [] } };
const openProduct = async (over: Partial<StoreProduct> = {}, answers: Answers = {}) => {
  const store = await openStore('/p/puppy', { ...BASE, EcommStoreProduct: { storeProduct: product(over) }, ...answers });
  await screen.findByRole('heading', { level: 1 });
  return store;
};

describe('splitFacts', () => {
  it('turns “name, dash, what it does” lines into rows and keeps the rest as prose', () => {
    expect(splitFacts('What they do:\n\nReal chicken – for muscle\nEgg: for growth\nMade in India')).toEqual({
      facts: [{ name: 'Real chicken', text: 'for muscle' }, { name: 'Egg', text: 'for growth' }],
      prose: 'Made in India',
    });
  });

  it('leaves a text with a single such line alone', () => {
    expect(splitFacts(' A soft bed - for old dogs. \nWash cold. ')).toEqual({ facts: [], prose: 'A soft bed - for old dogs. \nWash cold.' });
  });
});

describe('a product page', () => {
  it('says what the product is made of, line by line', async () => {
    const { user } = await openProduct({
      short_description: 'Real chicken first.',
      weight_volume: '1 kg',
      description: 'Real chicken – for muscle\nEgg – for growth\nMade in India.',
      ingredients: 'Chicken, egg, milk',
      highlights: ['No soya'],
      feeding_guide: '<p>Twice a day</p>',
      care_instructions: '<p>Keep dry</p>',
      specifications: [{ label: 'Protein', value: '30%' }],
      facets: [{ name: 'Life stage', values: ['Puppy', 'Junior'] }],
      faqs: [{ question: 'Is it safe?', answer: 'Yes.' }],
    });
    const details = screen.getByRole('region', { name: 'What’s in it, and why' });
    expect(within(details).getAllByRole('term')[0].textContent).toBe('Real chicken');
    expect(within(details).getByText('Made in India.')).toBeTruthy();
    expect(within(details).getByText('No soya')).toBeTruthy();
    for (const name of ['Ingredients', 'Feeding guide', 'Care instructions', 'Specifications']) await user.click(within(details).getByRole('button', { name }));
    expect(within(details).getByText('Puppy, Junior')).toBeTruthy();
    expect(within(details).getByText('Chicken, egg, milk')).toBeTruthy();
    expect(screen.getByText('1 kg')).toBeTruthy();
    const faq = screen.getByRole('button', { name: 'Is it safe?' });
    expect(faq.getAttribute('aria-expanded')).toBe('false');
    await user.click(faq);
    expect(faq.getAttribute('aria-expanded')).toBe('true');
  });

  it('reads a text pasted into two fields only once', async () => {
    await openProduct({ description: 'Soft and warm.', ingredients: ' Soft and warm. ' });
    expect(screen.getAllByText('Soft and warm.')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Ingredients' })).toBeNull();
  });

  it('keeps quiet about what the operator left out', async () => {
    await openProduct({ cod_available: false, return_window_days: 0 });
    expect(screen.getByRole('region', { name: 'Product details' })).toBeTruthy();
    expect(screen.queryByText('Cash on Delivery available')).toBeNull();
    expect(screen.queryByText(/day returns/)).toBeNull();
    expect(screen.queryByText('Not returnable')).toBeNull();
    expect(screen.queryByTestId('product-faqs')).toBeNull();
  });

  it('says when a product cannot come back, and what offer it carries', async () => {
    await openProduct({ returnable: false, offer_text: 'Free bowl' });
    expect(screen.getByText('Not returnable')).toBeTruthy();
    expect(screen.getByTestId('product-offer').textContent).toContain('Free bowl');
  });

  it('shows related products and those looked at before', async () => {
    localStorage.setItem('ecomm_recently_viewed', JSON.stringify(['puppy', 'bed']));
    await openProduct({}, { EcommStoreRelated: { storeRelatedProducts: cards(2, 'rel') }, EcommStoreProductsByIds: { storeProductsByIds: [card('bed', { title: 'Cosy bed' })] } });
    expect(within(await screen.findByRole('region', { name: 'You may also like' })).getAllByRole('article')).toHaveLength(2);
    expect(within(await screen.findByRole('region', { name: 'Recently viewed' })).getByRole('link', { name: 'Cosy bed' })).toBeTruthy();
  });
});

describe('the photos', () => {
  const current = () => screen.getAllByRole('tabpanel', { hidden: true }).findIndex((slide) => slide.getAttribute('aria-hidden') === 'false');

  it('step by arrows, thumbnails, keys and a swipe', async () => {
    const { user } = await openProduct({ image_url: 'https://img.test/c.jpg' });
    expect(current()).toBe(0);
    await user.click(screen.getByTestId('product-gallery-next'));
    expect(current()).toBe(1);
    await user.click(screen.getByTestId('product-gallery-previous'));
    expect(current()).toBe(0);
    const thumbs = screen.getAllByTestId('product-gallery-thumbnail');
    await user.click(thumbs[2]);
    expect(current()).toBe(2);
    await user.keyboard('{ArrowRight}');
    expect(current()).toBe(0);
    expect(document.activeElement).toBe(thumbs[0]);
    await user.keyboard('{ArrowLeft}');
    expect(current()).toBe(2);
    await user.keyboard('{Home}');
    expect(current()).toBe(0);
    await user.keyboard('{End}');
    expect(current()).toBe(2);
    await user.keyboard('x');
    expect(current()).toBe(2);
    const frame = screen.getAllByRole('tabpanel', { hidden: true })[0].parentElement?.parentElement as HTMLElement;
    fireEvent.pointerDown(frame, { clientX: 20, clientY: 0 });
    fireEvent.pointerUp(frame, { clientX: 200, clientY: 0 });
    expect(current()).toBe(1);
  });

  it('stand alone without controls when there is one, or none', async () => {
    const { unmount } = await openProduct({ images: [], image_url: 'https://img.test/only.jpg' });
    expect(screen.getByTestId('product-gallery').querySelector('img')?.getAttribute('src')).toBe('https://img.test/only.jpg');
    expect(screen.queryByTestId('product-gallery-next')).toBeNull();
    unmount();
    await openProduct({ images: [], image_url: '' });
    expect(screen.getByTestId('product-gallery')).toBeTruthy();
  });
});

describe('buying', () => {
  const sized = { has_variants: true, options: [{ name: 'Size', values: ['400 g', '1 kg', '3 kg'] }], variants: [variant('400 g', { price: 109, mrp: 0, discount_pct: 0 }), variant('1 kg', { images: ['https://img.test/1kg.jpg'] }), variant('3 kg', { in_stock: false, available: 0 })], default_variant_id: 'variant-1 kg' };
  const added = { EcommStoreAddToCart: { storeAddToCart: cartOf([cartLine('puppy')]) } };

  it('follows the chosen size, and says which are sold out', async () => {
    const { user } = await openProduct(sized);
    const sizes = screen.getByRole('group', { name: 'Size' });
    expect(within(sizes).getByRole('button', { name: '1 kg' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('5% off')).toBeTruthy();
    await user.click(within(sizes).getByRole('button', { name: '400 g' }));
    expect(screen.getByText('₹109')).toBeTruthy();
    expect(screen.queryByText('5% off')).toBeNull();
    await user.click(within(sizes).getByRole('button', { name: '400 g' }));
    expect(within(sizes).getByRole('button', { name: '400 g' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(sizes).getByRole('button', { name: '3 kg, sold out' }));
    expect(screen.queryByRole('button', { name: 'Add to Cart' })).toBeNull();
  });

  it('adds as many as the pill says, within the limits', async () => {
    const { user, asked } = await openProduct({ max_per_order: 2 }, added);
    const pill = screen.getByRole('group', { name: 'Quantity' });
    const less = within(pill).getByRole('button', { name: 'Decrease quantity' }) as HTMLButtonElement;
    const more = within(pill).getByRole('button', { name: 'Increase quantity' }) as HTMLButtonElement;
    expect(less.disabled).toBe(true);
    await user.click(more);
    expect(more.disabled).toBe(true);
    await user.click(less);
    await user.click(more);
    await user.click(screen.getByRole('button', { name: 'Add to Cart' }));
    await waitFor(() => expect(asked('EcommStoreAddToCart')[0]).toMatchObject({ product_id: 'puppy', qty: 2 }));
  });

  it('goes straight to checkout on Buy now, but not when the cart refused', async () => {
    const { user, at, unmount } = await openProduct({}, { ...added, EcommStoreCart: { storeCart: cartOf([cartLine('puppy')]) } });
    await user.click(screen.getByRole('button', { name: 'Buy now' }));
    await waitFor(() => expect(at()).toBe('/checkout'));
    unmount();
    const refused = await openProduct({}, { EcommStoreAddToCart: () => { throw new Error('Too many'); } });
    await refused.user.click(screen.getByRole('button', { name: 'Buy now' }));
    await waitFor(() => expect(refused.asked('EcommStoreAddToCart')).toHaveLength(1));
    expect(refused.at()).toBe('/p/puppy');
  });

  it('offers to subscribe where the store does', async () => {
    const { user } = await openProduct({ low_stock: true, max_per_order: 0 }, { EcommStoreSettings: { storeSettings: { ...SETTINGS, autoship_enabled: true, autoship_discount_pct: 5, autoship_frequencies: [4] } } });
    expect(screen.getByText('Hurry — only 40 left.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /5%/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});

describe('the delivery check', () => {
  const check = async (verdict: Record<string, unknown> | (() => never)) => {
    const answer = typeof verdict === 'function' ? verdict : { storeDeliveryCheck: { pincode: '201017', checked: true, serviceable: true, etd: '', courier_name: '', cod_available: false, __typename: 'StoreDeliveryCheck', ...verdict } };
    const store = await openProduct({}, { EcommStoreDeliveryCheck: answer });
    await store.user.type(screen.getByRole('textbox', { name: 'Check delivery pincode' }), '201017');
    await store.user.click(screen.getByRole('button', { name: 'Check' }));
    const text = (await screen.findByRole('alert')).textContent ?? '';
    store.unmount();
    return text;
  };

  it('answers for this product, whatever the courier says', async () => {
    expect(await check({ etd: '29 Dec' })).toContain('Delivery by 29 Dec');
    expect(await check({ cod_available: true })).toBe('We deliver here.Cash on Delivery available');
    expect(await check({ serviceable: false })).toContain('do not deliver to 201017');
    expect(await check({ checked: false })).toContain('could not confirm');
    expect(await check(() => { throw new Error('Courier offline'); })).toContain('Courier offline');
  });
});

describe('the reviews', () => {
  const review = { id: 'r1', user_name: 'Asha', rating: 5, comment: 'Loved it', images: [], seller_reply: 'Thank you', status: 'APPROVED', verified_buyer: false, created_at: '2026-12-01T00:00:00.000Z', __typename: 'StoreReview' };

  it('show the average, each star’s share and what buyers wrote', async () => {
    await openProduct({ rating: 4.5, rating_count: 2, star_counts: [0, 0, 0, 1] }, { EcommStoreProductReviews: { storeProductReviews: [review, { ...review, id: 'r2', comment: '', seller_reply: '' }] } });
    const reviews = screen.getByRole('region', { name: 'Ratings & reviews' });
    expect(await within(reviews).findByText('Loved it')).toBeTruthy();
    expect(within(reviews).getAllByText('Reply from the seller')).toHaveLength(1);
    expect(within(reviews).getByRole('progressbar', { name: '4 star: 1 reviews' }).getAttribute('aria-valuenow')).toBe('100');
    expect(within(reviews).getByRole('progressbar', { name: '5 star: 0 reviews' }).getAttribute('aria-valuenow')).toBe('0');
  });

  it('mark a buyer, and tell the writer where their own review has got to', async () => {
    const own = [{ ...review, verified_buyer: true }, { ...review, id: 'r2', status: 'PENDING' }, { ...review, id: 'r3', status: 'REJECTED' }];
    await openProduct({ rating_count: 1, star_counts: [0, 0, 0, 0, 1] }, { EcommStoreProductReviews: { storeProductReviews: own } });
    const items = await waitFor(() => {
      const found = within(screen.getByRole('region', { name: 'Ratings & reviews' })).getAllByText('Loved it').map((el) => el.closest('li') as HTMLElement);
      expect(found).toHaveLength(3);
      return found;
    });
    expect(items.map((li) => ['Verified buyer', 'Waiting for approval', 'Not shown'].filter((word) => within(li).queryByText(word)))).toEqual([['Verified buyer'], ['Waiting for approval'], ['Not shown']]);
  });

  it('take stars alone from a signed-in shopper, and say it waits for approval', async () => {
    const { user, asked } = await openProduct({}, { ...signInAs(), EcommStoreSubmitReview: { storeSubmitReview: { id: 'r9', __typename: 'ProductReview' } } });
    const reviews = within(screen.getByRole('region', { name: 'Ratings & reviews' }));
    fireEvent.click(await reviews.findByRole('radio', { name: /5 star/i }));
    await user.click(reviews.getByRole('button', { name: 'Submit review' }));
    expect(await reviews.findByText(/reads every review before it shows/)).toBeTruthy();
    const sent = asked('EcommStoreSubmitReview') as { input: Record<string, unknown> }[];
    expect(sent.map(({ input }) => [input.rating, input.comment])).toEqual([[5, undefined]]);
  });

  it('count nothing before anyone rated it', async () => {
    await openProduct({ rating_count: 1, star_counts: [] });
    expect(screen.getByRole('progressbar', { name: '5 star: 0 reviews' }).getAttribute('aria-valuenow')).toBe('0');
  });

  it('ask a visitor to sign in, and give a shopper the form', async () => {
    const { user, unmount } = await openProduct();
    expect(screen.getByText('No reviews yet.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sign in to write a review' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    unmount();
    await openProduct({}, signInAs());
    expect(await screen.findByRole('button', { name: 'Submit review' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in to write a review' })).toBeNull();
  });
});
