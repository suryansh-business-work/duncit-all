import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import StudioPageHeader from '../StudioPageHeader';
import AutoPodsPageHeader from '../../auto-pods/AutoPodsPageHeader';
import { renderWithProviders } from '../../../__tests__/render';

afterEach(cleanup);

const PRICE_RULES = 'Change your price on some days: extra on weekends, or a different price for set dates.';

describe('StudioPageHeader', () => {
  it('names the page, gives its hint, and explains it behind an ⓘ', async () => {
    renderWithProviders(<StudioPageHeader title="Price Rules" hint="Weekend and date prices" info={PRICE_RULES} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Price Rules' })).toBeTruthy();
    expect(screen.getByText('Weekend and date prices')).toBeTruthy();
    fireEvent.mouseOver(screen.getByRole('button', { name: 'About Price Rules' }));
    expect((await screen.findByRole('tooltip')).textContent).toBe(PRICE_RULES);
  });

  it('draws no ⓘ when the page has nothing to explain', () => {
    renderWithProviders(<StudioPageHeader title="Your Venues" hint="The venues you run" />);
    expect(screen.queryByRole('button', { name: /^About/ })).toBeNull();
  });
});

describe('AutoPodsPageHeader', () => {
  it('explains Auto Pods behind an ⓘ beside the title', async () => {
    const info = 'Ready-made pods with a venue and time already set. Claim one to host it.';
    renderWithProviders(<AutoPodsPageHeader title="Auto Pods" info={info} />);
    fireEvent.mouseOver(screen.getByRole('button', { name: 'About Auto Pods' }));
    expect((await screen.findByRole('tooltip')).textContent).toBe(info);
  });

  it('draws only the title when no ⓘ text is given', () => {
    renderWithProviders(<AutoPodsPageHeader title="Auto Pods" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Auto Pods' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^About/ })).toBeNull();
  });
});
