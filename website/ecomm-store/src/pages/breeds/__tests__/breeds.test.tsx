// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';

import { breed, section } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';

setUpStoreApp();

const PUG = breed('Pug', { votes: 3 });
const LIST = { EcommStoreBreeds: { storeBreeds: [PUG, breed('Boxer'), breed('Siamese', { pet: 'CAT' })] } };
/** A server that keeps its own count. */
const counting = (): Answers => {
  let votes = 3;
  return { EcommStoreVoteBreed: ({ voted }: { voted: boolean }) => { votes += voted ? 1 : -1; return { storeVoteBreed: { ...PUG, votes } }; } };
};
const circle = (name: RegExp) => screen.findByRole('button', { name });

describe('the breeds page', () => {
  it('counts a tap, says so, and takes it back on a second one', async () => {
    const { user, asked } = await openStore('/breeds', { ...LIST, ...counting() });
    expect(await screen.findByText('Most homes so far: Pug')).toBeTruthy();
    const pug = await circle(/^I have a Pug\. 3 at home/);
    expect(pug.getAttribute('aria-pressed')).toBe('false');
    await user.click(pug);
    expect((await circle(/^I have a Pug\. 4 at home/)).getAttribute('aria-pressed')).toBe('true');
    expect(within(pug).getByText('+1')).toBeTruthy();
    expect(screen.getByText('Pug counted. 4 people have one.')).toBeTruthy();
    await user.click(await circle(/^I have a Pug/));
    expect((await circle(/^I have a Pug\. 3 at home/)).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('Most homes so far: Pug')).toBeTruthy();
    expect(asked('EcommStoreVoteBreed').map((v) => v.voted)).toEqual([true, false]);
    expect(asked('EcommStoreVoteBreed')[0]).toMatchObject({ breed_id: 'Pug', cart_token: expect.stringMatching(/.{16,}/) });
  });

  it('puts the count back when the server says no', async () => {
    const { user } = await openStore('/breeds', { ...LIST, EcommStoreVoteBreed: () => { throw new Error('Too many taps'); } });
    await user.click(await circle(/^I have a Pug/));
    expect(await screen.findByText('Too many taps')).toBeTruthy();
    expect((await circle(/^I have a Pug\. 3 at home/)).getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the breeds this shopper picked before, and the cats at their own address', async () => {
    const { user, at } = await openStore('/breeds', { ...LIST, EcommStoreMyBreeds: { storeMyBreeds: ['Boxer'] } });
    await waitFor(async () => expect((await circle(/^I have a Boxer\. Be the first/)).getAttribute('aria-pressed')).toBe('true'));
    await user.click(screen.getByRole('link', { name: 'Cats' }));
    expect(at()).toBe('/breeds?pet=cats');
    expect(await circle(/Siamese/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pug/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cats' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByText(/Most homes/)).toBeNull();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Tell us its breed' }).getAttribute('href')).toBe('/contact');
  });

  it('says why when it cannot load', async () => {
    await openStore('/breeds', { EcommStoreBreeds: () => { throw new Error('Resting'); } });
    expect((await screen.findByRole('alert')).textContent).toContain('Resting');
  });
});

describe('BREEDS on the home page', () => {
  it('takes the same taps, and leads to every breed', async () => {
    const { user, asked } = await openStore('/', { EcommStoreHome: { storeHome: [section('BREEDS', { breeds: [PUG] })] }, ...counting() });
    await user.click(await circle(/^I have a Pug\. 3 at home/));
    expect(await circle(/^I have a Pug\. 4 at home/)).toBeTruthy();
    expect(asked('EcommStoreVoteBreed')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /all.*Which one is yours/i }).getAttribute('href')).toBe('/breeds');
  });
});

describe('TRUST_BAND', () => {
  it('gets its pets up when it comes into view', async () => {
    const watchers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(seen: (typeof watchers)[number]) { watchers.push(seen); } observe() { return undefined; } disconnect = disconnect; });
    const pet = { id: 'd', name: 'Dogs', slug: 'dogs', icon_url: '', image_url: 'https://img.test/dogs.png', description: '', __typename: 'StorePetType' };
    const item = { id: 'i', eyebrow: '', title: 'Fits well', subtitle: '', image_url: '', mobile_image_url: '', dark_image_url: '', dark_mobile_image_url: '', video_url: '', cta_label: '', link: '', __typename: 'StoreSectionItem' };
    await openStore('/', { EcommStoreHome: { storeHome: [section('TRUST_BAND', { items: [item], pet_types: [pet] })] } });
    await screen.findByText('Fits well');
    act(() => watchers.forEach((seen) => seen([{ isIntersecting: false }])));
    expect(disconnect).not.toHaveBeenCalled();
    act(() => watchers.forEach((seen) => seen([{ isIntersecting: true }])));
    expect(disconnect).toHaveBeenCalled();
  });
});
