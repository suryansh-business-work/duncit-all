import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import AppBottomBar from '../../components/AppBottomBar';

let roles: string[] | undefined;
let flags: { key: string; enabled: boolean }[] | undefined;
let products = true;
vi.mock('../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: roles ? { roles } : undefined }) }));
vi.mock('../../hooks/useFeatureFlag', () => ({ useFeatureFlag: () => products, usePublicFeatureFlags: () => flags }));
vi.mock('../../components/BottomNav', () => ({ default: () => <nav data-testid="member-bar" /> }));

function Where() {
  const { pathname, search } = useLocation();
  return <span data-testid="where">{`${pathname}${search}`}</span>;
}

const showAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppBottomBar />
      <Where />
    </MemoryRouter>,
  );

const tabs = async () => within(await screen.findByTestId('studio-tab-bar')).getAllByRole('button').map((tab) => tab.textContent);
const current = () => within(screen.getByTestId('studio-tab-bar')).getAllByRole('button').filter((tab) => tab.getAttribute('aria-current') === 'page').map((tab) => tab.textContent);

// The bar loads with the first studio page; loaded once here, so no test waits on it.
beforeAll(async () => {
  await import('../StudioTabBar');
}, 60_000);

beforeEach(() => {
  roles = ['HOST', 'VENUE_OWNER', 'ECOMM_MANAGER'];
  flags = undefined;
  products = true;
});

describe('the bar at the foot of a studio', () => {
  it('has the studio app’s own three tabs, named by the studio, and follows them', async () => {
    showAt('/host/options');
    expect(await tabs()).toEqual(['Dashboard', 'Studio', 'Account']);
    expect(screen.getByRole('navigation', { name: 'Host Studio' })).toBeInTheDocument();
    expect(current()).toEqual(['Dashboard']);
    fireEvent.click(screen.getByTestId('studio-tab-StudioTab'));
    expect(screen.getByTestId('where')).toHaveTextContent('/host/options?view=studio');
    expect(current()).toEqual(['Studio']);
    fireEvent.click(screen.getByTestId('studio-tab-AccountTab'));
    expect(current()).toEqual(['Account']);
  });

  it('marks Studio while its search is open', async () => {
    showAt('/host/options?search=1');
    await tabs();
    expect(current()).toEqual(['Studio']);
  });

  it('turns into Venue Smart’s tabs once any of its features is on, each opening its page', async () => {
    flags = [VENUE_SMART_FLAGS.POS, VENUE_SMART_FLAGS.TABLES].map((key) => ({ key, enabled: true }));
    showAt('/venues/options');
    expect(await tabs()).toEqual(['Home', 'POS', 'Tables', 'More']);
    fireEvent.click(screen.getByTestId('studio-tab-PosTab'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/pos');
    expect(current()).toEqual(['POS']);
  });

  it('marks no tab on a view that is none of them', async () => {
    flags = [{ key: VENUE_SMART_FLAGS.POS, enabled: true }];
    showAt('/venues/options?view=account');
    await tabs();
    expect(current()).toEqual([]);
  });

  it('keeps the member’s bar for an account without the studio, or with no answer yet', async () => {
    roles = ['HOST'];
    const { unmount } = showAt('/clubs/options');
    expect(await screen.findByTestId('member-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-tab-bar')).not.toBeInTheDocument();
    unmount();
    roles = undefined;
    showAt('/host/options');
    expect(await screen.findByTestId('member-bar')).toBeInTheDocument();
  });

  it('keeps the member’s bar in Brand Studio while products are switched off', async () => {
    products = false;
    showAt('/products/options');
    expect(await screen.findByTestId('member-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-tab-bar')).not.toBeInTheDocument();
  });

  it('keeps the member’s bar everywhere else', () => {
    showAt('/explore');
    expect(screen.getByTestId('member-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-tab-bar')).not.toBeInTheDocument();
  });
});
