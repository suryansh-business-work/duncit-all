import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { partnerUser, renderWithProviders } from '../../__tests__/render';
import { scriptedLink, type SentOperation } from '../../__tests__/groupC-link';
import { useStudioFlags } from '../../components/studio/useStudioFlags';
import VenueFeaturesPage from '.';

afterEach(cleanup);

/** What the sidebar leaves out right now. */
function HiddenPages() {
  return <output data-testid="hidden">{useStudioFlags().filter((flag) => flag.enabled === false).map((flag) => flag.key).join(',')}</output>;
}

const mount = (answers: Parameters<typeof scriptedLink>[0], roles = ['USER', 'VENUE_OWNER']) => {
  const sent: SentOperation[] = [];
  renderWithProviders(
    <>
      <HiddenPages />
      <VenueFeaturesPage />
    </>,
    { link: scriptedLink(answers, sent), user: partnerUser({ roles }) },
  );
  return sent;
};
const row = async (key: string) => within(await screen.findByTestId(`venue-feature-${key}`));

describe('VenueFeaturesPage', () => {
  it('switches a page off, and the sidebar drops it at once', async () => {
    const sent = mount({ MyHiddenVenueOptions: { myHiddenVenueOptions: [] }, SetMyVenueOption: { setMyVenueOption: ['food-menu'] } });
    expect(screen.getByRole('heading', { name: 'Choose features' })).toBeTruthy();
    fireEvent.click((await row('food-menu')).getByRole('switch'));
    await waitFor(() => expect(screen.getByTestId('hidden').textContent).toBe('studio_venue_food_menu'));
    expect(sent.find((op) => op.name === 'SetMyVenueOption')?.variables).toEqual({ option_key: 'food-menu', shown: false });
    // Still listed here, switched off: this page is where it is switched on again.
    expect(((await row('food-menu')).getByRole('switch') as HTMLInputElement).checked).toBe(false);
  });

  it('logs a refusal and says so', async () => {
    const warn = vi.spyOn(logs.portal['partners-app'], 'warn').mockImplementation(() => undefined);
    mount({ MyHiddenVenueOptions: { myHiddenVenueOptions: [] }, SetMyVenueOption: new Error('Access Denied') });
    fireEvent.click((await row('nearby')).getByRole('switch'));
    expect(await screen.findByText('Access Denied')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith('VenueFeaturesPage', 'features', { error: expect.anything() });
    warn.mockRestore();
  });

  it('has nothing to list until the partner is known', async () => {
    const sent: SentOperation[] = [];
    renderWithProviders(<VenueFeaturesPage />, { link: scriptedLink({ MyHiddenVenueOptions: { myHiddenVenueOptions: [] } }, sent), user: null });
    expect(await screen.findByTestId('venue-features')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
