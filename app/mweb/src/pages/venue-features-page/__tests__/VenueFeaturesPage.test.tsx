import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LocaleProvider } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { SmokeRoute } from '../../../__tests__/smoke-providers';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import { MWEB_FALLBACK_FLAT } from '../../../i18n/fallback';
import VenueFeaturesPage from '..';

const session = vi.hoisted(() => ({ me: null as { roles: string[] } | null }));
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: session.me, loading: false }) }));

afterEach(cleanup);

const mount = (roles: string[] | null, answers: Record<string, OpHandler> = {}) => {
  session.me = roles && { roles };
  render(
    <SmokeRoute
      pattern="/venues/features"
      concrete="/venues/features"
      link={opLink({ MyHiddenVenueOptions: () => ({ myHiddenVenueOptions: ['banners'] }), ...answers }).link}
    >
      <LocaleProvider fallback={MWEB_FALLBACK_FLAT}>
        <VenueFeaturesPage />
      </LocaleProvider>
    </SmokeRoute>,
  );
};
const row = async (key: string) => within(await screen.findByTestId(`venue-feature-${key}`));

describe('VenueFeaturesPage', () => {
  it('lists the owner’s pages as stored and switches one back on', async () => {
    mount(['VENUE_OWNER'], { SetMyVenueOption: () => ({ setMyVenueOption: [] }) });
    expect(await screen.findByRole('heading', { name: 'Choose features' })).toBeInTheDocument();
    const banners = (await row('banners')).getByRole('switch', { name: 'Banners' });
    expect(banners).not.toBeChecked();
    fireEvent.click(banners);
    await waitFor(() => expect(banners).toBeChecked());
  });

  it('logs a refusal and says so', async () => {
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    mount(['VENUE_OWNER'], {
      SetMyVenueOption: () => {
        throw new Error('Access Denied');
      },
    });
    fireEvent.click((await row('nearby')).getByRole('switch'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith('VenueFeaturesPage', 'features', { error: expect.anything() });
    warn.mockRestore();
  });

  it('has nothing to list until the account is known', async () => {
    mount(null);
    expect(await screen.findByTestId('venue-features')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
