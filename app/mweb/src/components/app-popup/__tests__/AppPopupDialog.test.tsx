/**
 * The marketing image shown over the app when it opens.
 *
 * It shows what the server offers and hides it the moment it is closed, here and
 * for good. What is new is who hears about it: a popup a campaign shows reports
 * that it was seen and that its button was pressed, and one made on its own
 * reports neither. The button is told before the close that follows it, or the
 * campaign would take the press for somebody turning it away.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_POPUP_DISMISSED_KEY } from '@duncit/utils';

const h = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock('../../../lib/app-campaign', () => ({ reportAppCampaign: h.report }));

import AppPopup, { ACTIVE_APP_POPUP, DISMISS_APP_POPUP, type ActiveAppPopup } from '..';
import { fallbackT } from '../../../i18n/fallback';

const POPUP: ActiveAppPopup = {
  id: 'p1',
  image_url: 'https://img.test/offer.jpg',
  close_button_enabled: true,
  cta_label: 'See pods',
  cta_url: '/pod-ideas',
  campaign_id: null,
};

/** What reached whom, in the order it did. */
let order: string[];

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const show = (popup: ActiveAppPopup | null, { failing = false } = {}) => {
  const dismissed = vi.fn(() => {
    order.push('dismissed');
    return failing ? { errors: [{ message: 'offline' }] } : { data: { dismissAppPopup: true } };
  });
  render(
    <MockedProvider
      mockLinkDefaultOptions={{ delay: 0 }}
      mocks={[
        { request: { query: ACTIVE_APP_POPUP, variables: { platform: 'WEB' } }, result: { data: { activeAppPopup: popup && { __typename: 'AppPopup', ...popup } } } },
        { request: { query: DISMISS_APP_POPUP, variables: { id: 'p1' } }, result: dismissed },
      ]}
    >
      <MemoryRouter initialEntries={['/']}>
        <AppPopup />
        <Where />
      </MemoryRouter>
    </MockedProvider>
  );
  return dismissed;
};

/** Long enough for the popup to have shown, when it was going to. */
const settled = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });

const events = () => h.report.mock.calls.map(([event]) => event).filter((event) => event.campaignId);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  order = [];
  h.report.mockImplementation(async (event: { campaignId?: string | null; kind: string }) => {
    if (event.campaignId) order.push(event.kind);
    return Boolean(event.campaignId);
  });
  vi.spyOn(window, 'open').mockImplementation(() => null);
});

describe('AppPopupDialog', () => {
  it('shows nothing, and reports nothing, when there is no popup for them', async () => {
    show(null);
    await settled();
    expect(screen.queryByTestId('app-popup')).not.toBeInTheDocument();
    expect(events()).toEqual([]);
  });

  it('shows nothing this browser has already closed, and reports no look at it', async () => {
    localStorage.setItem(APP_POPUP_DISMISSED_KEY, JSON.stringify(['p1']));
    show({ ...POPUP, campaign_id: 'c1' });
    await settled();
    expect(screen.queryByTestId('app-popup')).not.toBeInTheDocument();
    expect(events()).toEqual([]);
  });

  it('tells its campaign it was shown, once', async () => {
    show({ ...POPUP, campaign_id: 'c1' });
    await screen.findByTestId('app-popup');
    fireEvent.load(screen.getByTestId('app-popup-image'));
    expect(events()).toEqual([{ channel: 'POPUP', campaignId: 'c1', kind: 'VIEWED' }]);
  });

  it('tells its campaign the button was pressed, then closes it, then goes there', async () => {
    const dismissed = show({ ...POPUP, campaign_id: 'c1' });
    fireEvent.click(await screen.findByTestId('app-popup-cta'));
    expect(screen.getByTestId('where')).toHaveTextContent('/pod-ideas');
    await waitFor(() => expect(dismissed).toHaveBeenCalledTimes(1));
    expect(events().at(-1)).toEqual({ channel: 'POPUP', campaignId: 'c1', kind: 'CLICKED', url: '/pod-ideas' });
    expect(order).toEqual(['VIEWED', 'CLICKED', 'dismissed']);
    await waitFor(() => expect(screen.queryByTestId('app-popup')).not.toBeInTheDocument());
  });

  it('closes a campaign’s popup the way any popup is closed: the server knows what that means', async () => {
    const dismissed = show({ ...POPUP, campaign_id: 'c1' });
    fireEvent.click(await screen.findByTestId('app-popup-close'));
    await waitFor(() => expect(dismissed).toHaveBeenCalledTimes(1));
    expect(events().map(({ kind }) => kind)).toEqual(['VIEWED']);
    expect(JSON.parse(localStorage.getItem(APP_POPUP_DISMISSED_KEY) ?? '[]')).toEqual(['p1']);
  });

  it('works as it always did for a popup made on its own, and reports nothing', async () => {
    const dismissed = show({ ...POPUP, cta_url: 'https://forms.test/a', close_button_enabled: false });
    expect(await screen.findByTestId('app-popup-hint')).toHaveTextContent(fallbackT('mweb.appPopup.tapToClose'));
    fireEvent.click(screen.getByTestId('app-popup-cta'));
    expect(window.open).toHaveBeenCalledWith('https://forms.test/a', '_blank', 'noopener');
    expect(screen.getByTestId('where').textContent).toBe('/');
    await waitFor(() => expect(dismissed).toHaveBeenCalledTimes(1));
    expect(events()).toEqual([]);
  });

  it('stays closed when the server could not be told', async () => {
    const dismissed = show(POPUP, { failing: true });
    fireEvent.click(await screen.findByTestId('app-popup-close'));
    await waitFor(() => expect(dismissed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('app-popup')).not.toBeInTheDocument());
  });

  it('has no button when it goes nowhere', async () => {
    show({ ...POPUP, cta_url: '' });
    await screen.findByTestId('app-popup');
    expect(screen.queryByTestId('app-popup-cta')).not.toBeInTheDocument();
    expect(screen.queryByTestId('app-popup-hint')).not.toBeInTheDocument();
  });
});
