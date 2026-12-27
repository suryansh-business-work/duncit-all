// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';

import { breed, cartOf, section } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, signInAs, type Answers } from '../../../__tests__/support/store-app';
import { STORAGE_KEYS, removeStored } from '../../../lib/storage';

setUpStoreApp();

const PUG = breed('Pug', { votes: 3 });
const LIST = { EcommStoreBreeds: { storeBreeds: [PUG, breed('Boxer'), breed('Siamese', { pet: 'CAT' })] } };
/** A server that keeps its own count. */
const counting = (): Answers => {
  let votes = 3;
  return { EcommStoreVoteBreed: ({ voted }: { voted: boolean }) => { votes += voted ? 1 : -1; return { storeVoteBreed: { ...PUG, votes } }; } };
};
const circle = (name: RegExp) => screen.findByRole('button', { name });

const signIn = async (user: Awaited<ReturnType<typeof openStore>>['user']) => {
  const dialog = within(await screen.findByRole('dialog', { name: 'Sign in' }));
  await user.type(dialog.getByLabelText(/^Email/, { selector: 'input' }), 'aarav@example.com');
  await user.type(dialog.getByLabelText(/^Password/, { selector: 'input' }), 'only-for-this-test');
  await user.click(dialog.getByRole('button', { name: 'Sign in' }));
};
/** What the server answers a shopper who signs in on the page. */
const doorway = (): Answers => {
  const answers = signInAs();
  removeStored(STORAGE_KEYS.token);
  return { ...answers, EcommStoreGoogleSignInConfig: { publicClientConfig: { google_client_id: '' } }, EcommStoreLogin: { login: { token: 'token-1', __typename: 'AuthPayload' } }, EcommStoreMergeGuest: { storeMergeGuest: cartOf([]) } };
};

describe('the breeds page', () => {
  it('counts a tap, says so, and takes it back on a second one', async () => {
    const { user, asked } = await openStore('/breeds', { ...signInAs(), ...LIST, ...counting() });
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
    expect(asked('EcommStoreVoteBreed')).toMatchObject([{ breed_id: 'Pug', voted: true }, { breed_id: 'Pug', voted: false }]);
  });

  it('asks a guest to sign in first, then counts the breed they tapped', async () => {
    let mine: string[] = [];
    const { user, asked } = await openStore('/breeds', { ...doorway(), ...LIST, EcommStoreMyBreeds: () => ({ storeMyBreeds: mine }), EcommStoreVoteBreed: () => { mine = ['Pug']; return { storeVoteBreed: { ...PUG, votes: 4 } }; } });
    expect(await screen.findByRole('button', { name: /^Sign in to vote/ })).toBeTruthy();
    const pug = await circle(/^I have a Pug/);
    expect(pug.getAttribute('aria-haspopup')).toBe('dialog');
    await user.click(pug);
    expect(within(pug).queryByText('+1')).toBeNull();
    expect(asked('EcommStoreVoteBreed')).toEqual([]);
    await signIn(user);
    expect((await circle(/^I have a Pug\. 4 at home/)).getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('Pug counted. 4 people have one.')).toBeTruthy();
    expect(asked('EcommStoreVoteBreed')).toMatchObject([{ breed_id: 'Pug', voted: true }]);
    expect(screen.queryByRole('button', { name: /^Sign in to vote/ })).toBeNull();
  });

  it('drops the tap when sign-in is closed: signing in later counts nothing', async () => {
    const { user, asked } = await openStore('/breeds', { ...doorway(), ...LIST });
    await user.click(await circle(/^I have a Pug/));
    await user.click(within(await screen.findByRole('dialog', { name: 'Sign in' })).getByRole('button', { name: 'Close sign in' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: /^Sign in to vote/ }));
    await signIn(user);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Sign in to vote/ })).toBeNull());
    expect(asked('EcommStoreVoteBreed')).toEqual([]);
  });

  it('takes a tap even before it knows what was picked earlier', async () => {
    const { user } = await openStore('/breeds', { ...signInAs(), ...LIST, ...counting(), EcommStoreMyBreeds: () => new Promise(() => undefined) });
    await user.click(await circle(/^I have a Pug/));
    expect(await circle(/^I have a Pug\. 4 at home/)).toBeTruthy();
  });

  it('puts the count back when the server says no', async () => {
    const { user } = await openStore('/breeds', { ...signInAs(), ...LIST, EcommStoreVoteBreed: () => { throw new Error('Too many taps'); } });
    await user.click(await circle(/^I have a Pug/));
    expect(await screen.findByText('Too many taps')).toBeTruthy();
    expect((await circle(/^I have a Pug\. 3 at home/)).getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the breeds this shopper picked before, and the cats at their own address', async () => {
    const { user, at } = await openStore('/breeds', { ...signInAs(), ...LIST, EcommStoreMyBreeds: { storeMyBreeds: ['Boxer'] } });
    await waitFor(async () => expect((await circle(/^I have a Boxer\. Be the first/)).getAttribute('aria-pressed')).toBe('true'));
    await user.click(screen.getByRole('link', { name: 'Cats' }));
    expect(at()).toBe('/breeds?pet=cats');
    expect(await circle(/Siamese/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pug/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cats' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByText(/Most homes/)).toBeNull();
  });

  it('finds a breed by a part of its name', async () => {
    const { user } = await openStore('/breeds', LIST);
    await circle(/Pug/);
    await user.type(screen.getByRole('searchbox', { name: 'Find a breed' }), ' box');
    expect(screen.queryByRole('button', { name: /Pug/ })).toBeNull();
    expect(await circle(/Boxer/)).toBeTruthy();
  });

  it('says why when it cannot load', async () => {
    await openStore('/breeds', { EcommStoreBreeds: () => { throw new Error('Resting'); } });
    expect((await screen.findByRole('alert')).textContent).toContain('Resting');
  });
});

describe('“Other”', () => {
  const type = (name: string) => screen.findByRole('textbox', { name: new RegExp(name) });

  it('takes the name of a breed that is not here, starting from what was searched for', async () => {
    const { user, asked } = await openStore('/breeds', { ...signInAs(), ...LIST, EcommStoreNameBreed: { storeNameBreed: { name: 'Kombai', breed: null, __typename: 'StoreNamedBreed' } } });
    await circle(/Pug/);
    await user.type(screen.getByRole('searchbox', { name: 'Find a breed' }), 'Kombai');
    expect(screen.getByText(/No breed here matches “Kombai”/)).toBeTruthy();
    await user.click(await circle(/^Other/));
    expect((await type('Breed name') as HTMLInputElement).value).toBe('Kombai');
    await user.click(screen.getByRole('button', { name: 'Add my breed' }));
    expect(await screen.findByText(/^Thank you! Kombai is noted/)).toBeTruthy();
    expect(asked('EcommStoreNameBreed')).toEqual([{ name: 'Kombai', pet: 'DOG' }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await circle(/Pug/)).toBeTruthy();
  });

  it('counts a breed that was on the list after all', async () => {
    const { user } = await openStore('/breeds', { ...signInAs(), ...LIST, EcommStoreNameBreed: { storeNameBreed: { name: 'pug', breed: { ...PUG, votes: 4 }, __typename: 'StoreNamedBreed' } } });
    await user.click(await circle(/^Other/));
    await user.type(await type('Breed name'), 'pug');
    await user.click(screen.getByRole('button', { name: 'Add my breed' }));
    expect(await screen.findByText('Pug counted. 4 people have one.')).toBeTruthy();
    expect((await circle(/^I have a Pug\. 4 at home/)).getAttribute('aria-pressed')).toBe('true');
  });

  it('wants a name, passes on the server’s reason, and closes without sending', async () => {
    const { user, asked } = await openStore('/breeds', { ...signInAs(), ...LIST, EcommStoreNameBreed: () => { throw new Error('Use letters in the name'); } });
    await user.click(await circle(/^Other/));
    await user.click(await screen.findByRole('button', { name: 'Add my breed' }));
    expect(await screen.findByText('Type the breed’s name')).toBeTruthy();
    expect(asked('EcommStoreNameBreed')).toEqual([]);
    await user.type(await type('Breed name'), '!!');
    await user.click(screen.getByRole('button', { name: 'Add my breed' }));
    expect(await screen.findByText('Use letters in the name')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens for a guest once they have signed in', async () => {
    const { user } = await openStore('/breeds', { ...doorway(), ...LIST });
    await user.click(await circle(/^Other/));
    await signIn(user);
    expect(await type('Breed name')).toBeTruthy();
  });
});

describe('BREEDS on the home page', () => {
  it('takes the same taps, and leads to every breed', async () => {
    const { user, asked } = await openStore('/', { ...signInAs(), EcommStoreHome: { storeHome: [section('BREEDS', { breeds: [PUG] })] }, ...counting() });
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
