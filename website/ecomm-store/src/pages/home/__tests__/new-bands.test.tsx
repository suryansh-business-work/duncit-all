// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';

import { PET, blogPost, card, cards, petPod, section, sectionItem } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import type { StoreHomeReview, StoreHomeSection } from '../../../graphql/catalog';
import { clock, youtubeId } from '../sections/video/source';

setUpStoreApp();

const openHome = (sections: StoreHomeSection[], answers: Answers = {}) => openStore('/', { EcommStoreHome: { storeHome: sections }, ...answers });
const region = (name: string) => screen.findByRole('region', { name });

describe('PRODUCT_TABS', () => {
  const tabs: StoreHomeSection['tabs'] = [
    { source: 'NEWEST', products: cards(1, 'new') },
    { source: 'BESTSELLING', products: cards(2, 'best') },
  ];

  it('opens on new arrivals and swaps to best sellers, each with its own "View all"', async () => {
    const { user } = await openHome([section('PRODUCT_TABS', { title: 'Trending', tabs })]);
    const band = await region('Trending');
    const viewAll = () => within(screen.getByRole('region', { name: 'Trending' })).getByRole('link', { name: 'View all Trending' }).getAttribute('href');
    expect(within(band).getAllByRole('article')).toHaveLength(1);
    expect(viewAll()).toBe('/shop?sort=NEWEST');
    await user.click(within(band).getByRole('button', { name: 'New arrivals' }));
    await user.click(screen.getByRole('button', { name: 'Best sellers' }));
    expect(within(screen.getByRole('region', { name: 'Trending' })).getAllByRole('article')).toHaveLength(2);
    expect(viewAll()).toBe('/shop?sort=BESTSELLING');
    expect(screen.getByRole('button', { name: 'Best sellers' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('is named by the store when left blank, and hides with nothing to show', async () => {
    const { unmount } = await openHome([section('PRODUCT_TABS', { tabs })]);
    expect(await region('Trending products')).toBeTruthy();
    unmount();
    await openHome([section('PRODUCT_TABS', { title: 'No tabs' })]);
    expect(screen.queryByRole('region', { name: 'No tabs' })).toBeNull();
  });
});

describe('TRUST_BAND', () => {
  it('lists the reasons between two pets', async () => {
    await openHome([section('TRUST_BAND', { title: '', subtitle: 'Really.', pet_types: [PET], items: [sectionItem('a', { title: 'Easy returns', subtitle: 'From your order' }), sectionItem('b', { title: 'Tracked orders' })] })]);
    const band = await region('Loved by pets');
    expect(within(band).getByText('Really.')).toBeTruthy();
    expect(within(band).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Easy returnsFrom your order', 'Tracked orders']);
    expect(band.querySelectorAll(`img[src="${PET.image_url}"]`)).toHaveLength(1);
  });

  it('goes by the title the operator gave', async () => {
    await openHome([section('TRUST_BAND', { title: 'Why us', items: [sectionItem('a', { title: 'Tracked orders' })] })]);
    expect(within(await region('Why us')).queryByRole('img')).toBeNull();
  });

  it('hides without a reason', async () => {
    await openHome([section('TRUST_BAND', { title: 'No reasons' })]);
    expect(screen.queryByRole('region', { name: 'No reasons' })).toBeNull();
  });
});

describe('USP_STRIP', () => {
  it('lists its points under an optional title', async () => {
    await openHome([section('USP_STRIP', { title: 'Why buy here', items: [sectionItem('a', { title: 'Free delivery', subtitle: 'Above ₹499', image_url: 'https://img.test/van.svg' }), sectionItem('b', { title: 'Tracked' })] }), section('USP_STRIP', { id: 'bare', items: [sectionItem('c', { title: 'Bare point' })] })]);
    const strip = await region('Why buy here');
    expect(within(strip).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Free deliveryAbove ₹499', 'Tracked']);
    expect(strip.querySelector('img[src="https://img.test/van.svg"]')).toBeTruthy();
    expect(screen.getByText('Bare point')).toBeTruthy();
  });
});

describe('PET_PODS', () => {
  it('shows pods that are over as such, to look at but not to book', async () => {
    await openHome([section('PET_PODS', { title: 'Pet pods' })], { EcommStorePetPods: { storePetPods: [petPod('walk', { ended: true })] } });
    const pod = within(await region('Pet pods')).getByRole('article');
    expect(pod.textContent).toContain('Ended');
    expect(pod.textContent).not.toContain('₹746');
    expect(within(pod).getByRole('link', { name: 'See Pod walk (opens in a new tab)' })).toBeTruthy();
  });
});

describe('CATEGORY_ICONS', () => {
  it("draws the operator's own circles in place of the categories", async () => {
    await openHome([
      section('CATEGORY_ICONS', {
        categories: [{ id: 'gear', name: 'Gear', slug: 'gear', image_url: '' }],
        items: [sectionItem('t', { title: 'Treats', link: '/search?q=treats' }), sectionItem('all', { title: 'Everything' })],
      }),
    ]);
    const band = await region('Shop by category');
    expect(within(band).getAllByRole('listitem').map((li) => within(li).getByRole('link').getAttribute('href'))).toEqual(['/search?q=treats', '/shop']);
    expect(within(band).queryByText('Gear')).toBeNull();
  });
});

describe('BLOG and FAQS', () => {
  it('BLOG shows the latest posts with the way to them all', async () => {
    await openHome([section('BLOG', { posts: [blogPost('walks')] }), section('BLOG', { id: 'none', title: 'No posts' })]);
    const band = await region('Pet care blog');
    expect(within(band).getByRole('link', { name: 'Post walks' })).toBeTruthy();
    expect(within(band).getByRole('link', { name: 'View all Pet care blog' }).getAttribute('href')).toBe('/blog');
    expect(screen.queryByRole('region', { name: 'No posts' })).toBeNull();
  });

  it('FAQS open to their answers', async () => {
    const { user } = await openHome([section('FAQS', { subtitle: 'Quick answers.', items: [sectionItem('q', { title: 'Where is my order?', subtitle: 'In your account.' })] }), section('FAQS', { id: 'bare', title: 'Just questions', items: [sectionItem('b', { title: 'Why?', subtitle: 'Because.' })] }), section('FAQS', { id: 'none', title: 'No questions' })]);
    const band = await region('Good to know');
    expect(within(band).getByText('Quick answers.')).toBeTruthy();
    const row = within(band).getByRole('button', { name: 'Where is my order?' });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    await user.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(within(band).getByText('In your account.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'No questions' })).toBeNull();
  });
});

describe('REVIEWS', () => {
  const quote = (over: Partial<StoreHomeReview>): StoreHomeReview => ({ id: 'r', rating: 5, comment: 'Fits well', reviewer: 'Neha', source: 'STORE', product_title: '', product_slug: '', product_image_url: '', ...over });

  it('quotes each shopper, the product it is about, and where it was said', async () => {
    await openHome([
      section('REVIEWS', { reviews: [quote({ product_title: 'Dog harness', product_slug: 'harness' }), quote({ id: 's', reviewer: '', source: 'INSTAGRAM', comment: 'Lovely', rating: 4 }), quote({ id: 'x', reviewer: 'Sample', source: 'SAMPLE' })] }),
    ]);
    const band = await region('What pet parents say');
    const [first, second, sample] = within(band).getAllByRole('figure');
    expect(within(first).getByRole('link', { name: 'Dog harness' }).getAttribute('href')).toBe('/p/harness');
    expect(within(first).getByRole('img', { name: '5 stars' })).toBeTruthy();
    expect(second.textContent).toContain('A Duncit shopper');
    expect(second.textContent).toContain('From Instagram');
    expect(within(second).queryByRole('link')).toBeNull();
    expect(sample.textContent).toContain('Sample review');
  });

  it('invites the first one, signing the shopper in before the form', async () => {
    const { user } = await openHome([section('REVIEWS')]);
    const band = await region('What pet parents say');
    expect(within(band).queryByRole('figure')).toBeNull();
    await user.click(within(band).getByRole('button', { name: 'Write a review' }));
    expect(await screen.findByRole('dialog', { name: 'Sign in' })).toBeTruthy();
  });

  it('keeps the form open, saying why, when the review cannot be saved', async () => {
    const { user } = await openHome([section('REVIEWS')], { ...signInAs(), EcommStoreSubmitFeedback: () => { throw new Error('Try again soon'); } });
    await user.click(await screen.findByRole('button', { name: 'Write a review' }));
    const form = within(await screen.findByRole('dialog', { name: 'Write a review' }));
    fireEvent.click(form.getByRole('radio', { name: /5 star/i }));
    await user.type(form.getByRole('textbox', { name: /Your review/ }), 'Good');
    await user.click(form.getByRole('button', { name: 'Submit review' }));
    expect(await form.findByText('Try again soon')).toBeTruthy();
    expect(form.getByRole('button', { name: 'Submit review' })).toBeTruthy();
  });

  it('sends a signed-in shopper’s words for approval', async () => {
    const { user, asked } = await openHome([section('REVIEWS')], { ...signInAs(), EcommStoreSubmitFeedback: { storeSubmitFeedback: true } });
    await user.click(await screen.findByRole('button', { name: 'Write a review' }));
    let form = within(await screen.findByRole('dialog', { name: 'Write a review' }));
    await user.click(form.getByRole('button', { name: 'Submit review' }));
    expect(await form.findByText('Write a few words')).toBeTruthy();
    expect(form.getByText('Choose a star rating')).toBeTruthy();
    expect(asked('EcommStoreSubmitFeedback')).toEqual([]);
    // Not through the pointer: jsdom gives the stars no width to point at.
    fireEvent.click(form.getByRole('radio', { name: /4 star/i }));
    await user.type(form.getByRole('textbox', { name: /Your review/ }), 'Quick delivery');
    await user.click(form.getByRole('button', { name: 'Submit review' }));
    expect(await form.findByText(/reads every review before it shows/)).toBeTruthy();
    expect(asked('EcommStoreSubmitFeedback')).toEqual([{ input: { rating: 4, comment: 'Quick delivery' } }]);
    await user.click(form.getByRole('button', { name: 'Close the review form' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Write a review' }));
    form = within(await screen.findByRole('dialog', { name: 'Write a review' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('VIDEO', () => {
  const film = (over = {}) => section('VIDEO', { items: [sectionItem('v', { eyebrow: 'Our story', title: 'More living', subtitle: 'Less scrolling.', video_url: 'https://media.test/a.mp4', link: '/pages/about', cta_label: 'About', ...over })] });

  it('loads the film only once play is pressed, then answers every control', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    const { user } = await openHome([film()]);
    const band = await region('More living');
    expect(within(band).getByRole('link', { name: 'About' }).getAttribute('href')).toBe('/pages/about');
    expect(band.querySelector('video')).toBeNull();
    await user.click(within(band).getByRole('button', { name: 'Play the video: More living' }));
    const video = band.querySelector('video') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('https://media.test/a.mp4');

    Object.defineProperty(video, 'duration', { configurable: true, value: 92 });
    fireEvent.loadedMetadata(video);
    video.currentTime = 7;
    fireEvent.timeUpdate(video);
    const scrubber = within(band).getByRole('slider', { name: 'Move through the video' });
    expect(scrubber.getAttribute('aria-valuetext')).toBe('0:07 / 1:32');
    fireEvent.change(scrubber, { target: { value: '30' } });
    expect(video.currentTime).toBe(30);

    await user.click(within(band).getByRole('button', { name: 'Pause' }));
    expect(pause).toHaveBeenCalledTimes(1);
    fireEvent.pause(video);
    await user.click(within(band).getByRole('button', { name: 'Play' }));
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.play(video);

    await user.click(within(band).getByRole('button', { name: 'Turn sound off' }));
    expect(video.muted).toBe(true);
    fireEvent.volumeChange(video);
    expect(within(band).getByRole('button', { name: 'Turn sound on' })).toBeTruthy();
  });

  it('goes full screen where it can, and leaves the button on play when starting is refused', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('NotAllowed'));
    const { user } = await openHome([film()]);
    const band = await region('More living');
    await user.click(within(band).getByRole('button', { name: /Play the video/ }));
    // A browser without element full screen changes nothing.
    await user.click(within(band).getByRole('button', { name: 'Full screen' }));
    const full = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: full });
    await user.click(within(band).getByRole('button', { name: 'Full screen' }));
    expect(full).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
    fireEvent.pause(band.querySelector('video') as HTMLVideoElement);
    await act(async () => fireEvent.click(within(band).getByRole('button', { name: 'Play' })));
    expect(within(band).getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('plays a YouTube film in its own frame', async () => {
    const { user } = await openHome([film({ title: '', eyebrow: '', subtitle: '', link: '', video_url: 'https://youtu.be/abc123' })]);
    const band = await region('Watch');
    await user.click(within(band).getByRole('button', { name: 'Play the video: Watch' }));
    expect(within(band).getByTitle('Watch').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0');
    expect(within(band).queryByRole('link')).toBeNull();
  });

  it('words its button itself when the operator did not, and hides without a film', async () => {
    const { unmount } = await openHome([film({ cta_label: '' })]);
    expect(within(await region('More living')).getByRole('link', { name: 'Shop now' })).toBeTruthy();
    unmount();
    await openHome([film({ video_url: '' }), section('VIDEO', { id: 'empty' })]);
    expect(screen.queryByRole('region', { name: 'More living' })).toBeNull();
  });

  it.each([
    ['https://www.youtube.com/watch?v=a1', 'a1'],
    ['https://m.youtube.com/shorts/b2', 'b2'],
    ['https://youtube.com/embed/c3', 'c3'],
    ['https://www.youtube.com/', ''],
    ['https://youtube.com/embed', ''],
    ['https://media.test/a.mp4', ''],
    ['not a link', ''],
  ])('reads %s as the video "%s"', (address, id) => {
    expect(youtubeId(address)).toBe(id);
  });

  it('writes a time as a player does', () => {
    expect([0, 7.6, 92].map(clock)).toEqual(['0:00', '0:07', '1:32']);
  });
});

describe('the sizes on a card', () => {
  const size = (label: string, price: number, in_stock = true) => ({ variant_id: label, label, price, mrp: price * 2, discount_pct: 50, lowest_price_30d: price * 2, in_stock, __typename: 'StoreCardOption' });
  const harness = card('harness', { title: 'Harness', has_variants: true, lead_variant_id: 'S', price: 100, options: [size('S', 100), size('M', 150), size('L', 200, false), size('XL', 250)] });

  it('price and add the one picked from the list of all of them', async () => {
    const { user, asked } = await openHome([section('PRODUCT_SLIDER', { title: 'Gear', products: [harness] })], { EcommStoreAddToCart: () => { throw new Error('busy'); } });
    const item = within(await region('Gear')).getByRole('article');
    expect(within(item).getByText('₹100')).toBeTruthy();
    await user.click(within(item).getByRole('button', { name: 'S · 4 options. Choose a size of Harness' }));
    const list = within(await screen.findByRole('menu', { name: 'Size of Harness' }));
    expect(list.getAllByRole('menuitem').map((o) => [o.textContent, o.getAttribute('aria-disabled')])).toEqual([['S · ₹100', null], ['M · ₹150', null], ['L · ₹200', 'true'], ['XL · ₹250', null]]);
    await user.click(list.getByRole('menuitem', { name: 'M · ₹150' }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(within(item).getByText('₹150')).toBeTruthy();
    // What it is down from is that size's own 30-day price.
    expect(item.textContent).toContain('50% off ₹300, the lowest price in the 30 days before');
    await user.click(within(item).getByTestId('product-card-add'));
    await waitFor(() => expect(JSON.stringify(asked('EcommStoreAddToCart'))).toContain('"M"'));
  });

  it('close without a change, and call weighed sizes pack sizes', async () => {
    await openHome([section('PRODUCT_SLIDER', { title: 'Gear', products: [card('food', { title: 'Food', lead_variant_id: '1 kg', options: [size('400 g', 100), size('1 kg', 150)] })] })]);
    const item = within(await region('Gear')).getByRole('article');
    const picker = within(item).getByRole('button', { name: '1 kg · 2 pack sizes. Choose a size of Food' });
    fireEvent.click(picker);
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(picker.getAttribute('aria-expanded')).toBe('false');
  });

  it('are left out when there is nothing to pick', async () => {
    await openHome([section('PRODUCT_SLIDER', { title: 'Gear', products: [card('one', { options: [size('Only', 10)] })] })]);
    expect(within(await region('Gear')).queryByRole('button', { name: /Choose a size/ })).toBeNull();
  });
});
