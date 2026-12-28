// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';

import { petPod } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';

setUpStoreApp();

describe('/pet-pods', () => {
  it('lists every upcoming pod in full, and invites hosts', async () => {
    const { asked } = await openStore('/pet-pods', { EcommStorePetPods: { storePetPods: [petPod('walk', { perks: ['Water bowls', 'Treats'] }), petPod('bare', { description: '', perks: [] })] } });
    const [walk, bare] = await screen.findAllByRole('article');
    expect(asked('EcommStorePetPods')).toEqual([{ limit: 24 }]);
    expect(within(walk).getByRole('heading', { level: 2, name: 'Pod walk' })).toBeTruthy();
    expect(within(walk).getByText('Bring your dog.')).toBeTruthy();
    expect(within(walk).getByText('Water bowls, Treats')).toBeTruthy();
    expect(within(walk).getByText('High Tails Pet Cafe, Lucknow')).toBeTruthy();
    expect(within(bare).queryByText('Bring your dog.')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Want to host one?' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Book a call' })[0].getAttribute('href')).toContain('host');
  });

  it('says so when none is coming up', async () => {
    await openStore('/pet-pods', { EcommStorePetPods: { storePetPods: [] } });
    expect(await screen.findByText('No pet pods coming up')).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('says why when they cannot load', async () => {
    await openStore('/pet-pods', { EcommStorePetPods: () => { throw new Error('Pods are asleep'); } });
    expect((await screen.findByRole('alert')).textContent).toContain('Pods are asleep');
  });

  it('shows the latest ones that are over while none is coming up, and says so', async () => {
    await openStore('/pet-pods', { EcommStorePetPods: { storePetPods: [petPod('walk', { ended: true })] } });
    expect(await screen.findByText(/No pet pod is open for booking right now/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See Pod walk (opens in a new tab)' })).toBeTruthy();
  });
});
