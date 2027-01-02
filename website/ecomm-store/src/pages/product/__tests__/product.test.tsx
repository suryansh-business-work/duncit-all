// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { NO_FACTS, SETTINGS, card, cartLine, cartOf, cards, product, variant } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import type { StoreProduct, StoreVariant } from '../../../graphql/product';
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
      short_description: '**Real chicken** first.',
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
    expect(await screen.findByText('Real chicken first.')).toBeTruthy();
    const details = screen.getByRole('region', { name: 'What’s in it, and why' });
    expect(within(details).getAllByRole('term')[0].textContent).toBe('Real chicken');
    expect(within(details).getByText('Made in India.')).toBeTruthy();
    expect(within(details).getByText('No soya')).toBeTruthy();
    for (const name of ['Ingredients', 'Feeding guide', 'Care instructions', 'Specifications']) await user.click(within(details).getByRole('button', { name }));
    expect(within(details).getByText('Puppy, Junior')).toBeTruthy();
    expect(within(details).getByText('Chicken, egg, milk')).toBeTruthy();
    expect(screen.getByText('1 kg')).toBeTruthy();
    const faq = screen.getByRole('button', { name: 'Is it safe?' });
    // Every answer starts open, and can be closed.
    expect(faq.getAttribute('aria-expanded')).toBe('true');
    await user.click(faq);
    expect(faq.getAttribute('aria-expanded')).toBe('false');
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
    expect(screen.getByText('5% off ₹290, the lowest price in the 30 days before')).toBeTruthy();
    expect(screen.getByText('MRP ₹290')).toBeTruthy();
    await user.click(within(sizes).getByRole('button', { name: '400 g' }));
    expect(screen.getByText('₹109')).toBeTruthy();
    expect(screen.queryByText(/5% off/)).toBeNull();
    expect(screen.queryByText(/^MRP/)).toBeNull();
    await user.click(within(sizes).getByRole('button', { name: '400 g' }));
    expect(within(sizes).getByRole('button', { name: '400 g' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(sizes).getByRole('button', { name: '3 kg, sold out' }));
    expect(screen.queryByRole('button', { name: 'Add to Cart' })).toBeNull();
  });

  it('picks a colour by its photo and a size by its name, and keeps the size when the colour changes', async () => {
    const coat = (colour: string, size: string, over: Partial<StoreVariant> = {}) => variant(`${colour} / ${size}`, { option_values: [{ name: 'Colour', value: colour }, { name: 'Size', value: size }], images: [`https://img.test/${colour}.jpg`], ...over });
    const { user } = await openProduct({
      has_variants: true,
      options: [{ name: 'Colour', values: ['Red', 'Blue'] }, { name: 'Size', values: ['S', 'M'] }],
      variants: [coat('Red', 'S'), coat('Red', 'M'), coat('Blue', 'M'), coat('Blue', 'S', { in_stock: false, available: 0 })],
      default_variant_id: 'variant-Red / M',
    });
    const colours = within(screen.getByRole('group', { name: 'Colour' }));
    expect(colours.getByRole('button', { name: 'Blue' }).querySelector('img')?.getAttribute('src')).toBe('https://img.test/Blue.jpg');
    expect(screen.getByText('Colour').parentElement?.textContent).toBe('Colour Red');
    await user.click(colours.getByRole('button', { name: 'Blue' }));
    expect(screen.getByText('Colour').parentElement?.textContent).toBe('Colour Blue');
    const sizes = within(screen.getByRole('group', { name: 'Size' }));
    expect(sizes.getByRole('button', { name: 'M' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('tabpanel', { hidden: true })[0].querySelector('img')?.getAttribute('src')).toBe('https://img.test/Blue.jpg');
    await user.click(sizes.getByRole('button', { name: 'S, sold out' }));
    expect(screen.queryByRole('button', { name: 'Add to Cart' })).toBeNull();
  });

  it('names the colours while one of them has no photo', async () => {
    const plain = (colour: string, images: string[]) => variant(colour, { option_values: [{ name: 'Colour', value: colour }], images });
    await openProduct({ has_variants: true, options: [{ name: 'Colour', values: ['Red', 'Blue'] }], variants: [plain('Red', ['https://img.test/Red.jpg']), plain('Blue', [])], default_variant_id: 'variant-Red' });
    expect(within(screen.getByRole('group', { name: 'Colour' })).getByRole('button', { name: 'Blue' }).textContent).toBe('Blue');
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

  it('states low stock plainly, and offers to subscribe where the store does', async () => {
    const { user } = await openProduct({ low_stock: true, max_per_order: 0 }, { EcommStoreSettings: { storeSettings: { ...SETTINGS, autoship_enabled: true, autoship_discount_pct: 5, autoship_frequencies: [4] } } });
    expect(screen.getByText('40 in stock.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /5%/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('says until when a sale price holds, and that a product is a best seller', async () => {
    await openProduct({ sale_ends_at: '2026-12-31T12:30:00.000Z', is_bestseller: true });
    await waitFor(() => expect(screen.getByText(/^Sale price until 31 Dec 2026/)).toBeTruthy());
    expect(screen.getByText('Bestseller')).toBeTruthy();
  });

  it('says what delivery and Cash on Delivery add, in the store’s own figures', async () => {
    const costs = async (settings: Record<string, unknown>, over: Partial<StoreProduct> = {}) => {
      const { unmount } = await openProduct(over, { EcommStoreSettings: { storeSettings: { ...SETTINGS, ...settings } } });
      const text = screen.getByTestId('product-delivery-costs').textContent;
      unmount();
      return text;
    };
    const full = 'Delivery is about ₹79. The exact charge depends on your pincode.Delivery is free on orders of ₹499 or more.';
    const both = 'Pay online at checkout, or by Cash on Delivery.';
    const online = 'Pay online at checkout.';
    expect(await costs({ cod_fee: 30 })).toBe(`${full}${both}Cash on Delivery adds ₹30.`);
    expect(await costs({ cod_fee: 30 }, { cod_available: false })).toBe(`${full}${online}`);
    expect(await costs({ cod_fee: 30, cod_enabled: false })).toBe(`${full}${online}`);
    expect(await costs({ flat_shipping_fee: 0, free_shipping_above: 0, cod_enabled: false })).toBe(`The delivery charge depends on your pincode.${online}`);
  });
});

describe('what the seller states', () => {
  const facts = { ...NO_FACTS, seller: 'Seller Co, Lucknow', country_of_origin: 'India', shelf_life_days: 180, return_shipping: 'The buyer pays', warranty: '6 months on stitching' };
  const stated = () => within(screen.getByTestId('product-stated-facts')).getAllByRole('term').map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);

  it('is listed without the facts nobody filled in', async () => {
    const { unmount } = await openProduct({ facts });
    expect(stated()).toEqual(['Seller: Seller Co, Lucknow', 'Country of origin: India', 'Stays good for: 180 days while sealed', 'Cost of sending it back: The buyer pays', 'Warranty or guarantee: 6 months on stitching']);
    unmount();
    await openProduct({ facts, returnable: false });
    expect(stated()).not.toContain('Cost of sending it back: The buyer pays');
  });

  it('is left out altogether while nothing is stated', async () => {
    await openProduct();
    expect(screen.queryByTestId('product-stated-facts')).toBeNull();
  });
});

describe('before an Autoship starts', () => {
  const plan = async (settings: Record<string, unknown> = {}, over: Partial<StoreProduct> = {}) => {
    const store = await openProduct(over, { ...signInAs(), EcommStoreMyAddresses: { myAddresses: [] }, EcommStoreSettings: { storeSettings: { ...SETTINGS, autoship_enabled: true, autoship_discount_pct: 5, autoship_frequencies: [2, 4], cod_fee: 30, ...settings } } });
    await waitFor(() => expect(store.asked('EcommStoreMe').length).toBeGreaterThan(0));
    await store.user.click(await screen.findByRole('button', { name: /5%/ }));
    await screen.findByTestId('autoship-plan-costs');
    return store;
  };
  const rows = () => within(screen.getByTestId('autoship-plan-costs')).getAllByRole('term').map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);

  it('the form shows the price, the charges, the first date and how to stop', async () => {
    const { user } = await plan();
    // 275 less 5%, rounded down to a whole rupee off.
    await waitFor(() => expect(rows()).toEqual(['Goods in each delivery: ₹262', 'Delivery each time: About ₹79, depending on your pincode', 'How often: Every 2 weeks', 'First reminder: 09 Jan 2027']));
    expect(screen.getByTestId('autoship-plan-costs').textContent).toContain('Nothing is ordered until you place the order yourself.');
    expect(screen.getByTestId('autoship-plan-costs').textContent).toContain('You can pause or cancel at any time');
    await user.click(screen.getByRole('radio', { name: /Place it automatically/ }));
    expect(rows()).toEqual(['Goods in each delivery: ₹262', 'Delivery each time: About ₹79, depending on your pincode', 'Cash on Delivery fee each time: ₹30', 'How often: Every 2 weeks', 'First order: 26 Dec 2026']);
    expect(screen.getByTestId('autoship-plan-costs').textContent).toContain('We email you 3 days before each later order');
  });

  it('says when delivery is free, and when only the pincode can tell', async () => {
    const { unmount } = await plan({}, { price: 600 });
    expect(rows()).toContain('Delivery each time: Free');
    unmount();
    await plan({ flat_shipping_fee: 0, free_shipping_above: 0 });
    expect(rows()).toContain('Delivery each time: Depends on your pincode');
  });
});

describe('the delivery check', () => {
  const check = async (verdict: Record<string, unknown> | (() => never)) => {
    const answer = typeof verdict === 'function' ? verdict : { storeDeliveryCheck: { pincode: '201017', checked: true, serviceable: true, etd: '', courier_name: '', cod_available: false, delivery_charge: null, __typename: 'StoreDeliveryCheck', ...verdict } };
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
    expect(await check({ delivery_charge: 62 })).toContain('Delivery charge for one: ₹62');
    expect(await check({ delivery_charge: 0 })).toContain('Delivery is free');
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
