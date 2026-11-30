/**
 * Host Options > Venue Offer Pricing: the signed-in host's own switches, read
 * and saved through the server as the host's (never a venue's or Finance's).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import HostOfferPricingPage from './HostOfferPricingPage';
import { renderWithProviders } from '../../__tests__/render';
import { recordNotices } from '../../__tests__/groupC-notices';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '../../__tests__/groupC-link';

let notices: ReturnType<typeof recordNotices>;
beforeEach(() => {
  notices = recordNotices();
});
afterEach(() => {
  notices.stop();
  cleanup();
});

/** GST left to follow the venue, Duncit's commission set on top; Finance's defaults both inside. */
const own = {
  myVenuePricingInclusion: { __typename: 'VenuePricingInclusion', venue_gst_inclusive: null, venue_commission_inclusive: false },
  venuePricingInclusionDefaults: { __typename: 'VenuePricingInclusionDefaults', gst_inclusive: true, commission_inclusive: true },
};

const mount = (answers: Record<string, ScriptedAnswer>, sent: SentOperation[] = []) =>
  renderWithProviders(<HostOfferPricingPage />, { route: '/host/offer-pricing', link: scriptedLink(answers, sent) });

const followBox = (key: string) => {
  const input = screen.getByTestId(`host-pricing-inclusion-${key}-follow`).querySelector('input');
  if (!input) throw new Error(`no follow box for ${key}`);
  return input;
};

describe('HostOfferPricingPage', () => {
  it('shows the host’s own switches under the option’s title and hint', async () => {
    mount({ MyVenuePricingInclusion: own });

    expect(screen.getByRole('heading', { name: 'Venue Offer Pricing' })).toBeTruthy();
    expect(screen.getByText('Whether your venue offers include GST and Duncit’s commission')).toBeTruthy();
    const card = await screen.findByTestId('host-pricing-inclusion');
    // GST follows the venue (and shows what that means today); the commission is the host's own: on top.
    expect(followBox('venue_gst_inclusive').checked).toBe(true);
    expect(followBox('venue_commission_inclusive').checked).toBe(false);
    expect(within(card).getByTestId('host-pricing-inclusion-venue_commission_inclusive-hint').textContent).toBe(
      'Off: Duncit’s commission is added on top of the offered price.',
    );
  });

  it('saves a change as the host’s own and says so', async () => {
    const sent: SentOperation[] = [];
    mount(
      {
        MyVenuePricingInclusion: own,
        SetMyVenuePricingInclusion: {
          setMyVenuePricingInclusion: { __typename: 'VenuePricingInclusion', venue_gst_inclusive: null, venue_commission_inclusive: true },
        },
      },
      sent,
    );
    await screen.findByTestId('host-pricing-inclusion');
    fireEvent.click(screen.getByRole('switch', { name: 'Duncit commission included in the price' }));
    const save = screen.getByTestId('host-pricing-inclusion-save');
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);

    await waitFor(() => expect(notices.notices.map((n) => n.message)).toContain('Pricing settings saved'));
    // The followed GST switch is sent as null (keep following); the commission as the host set it.
    expect(sent.find((op) => op.name === 'SetMyVenuePricingInclusion')?.variables).toEqual({
      input: { venue_gst_inclusive: null, venue_commission_inclusive: true },
    });
  });

  it('says the settings could not be loaded instead of showing switches it cannot vouch for', async () => {
    mount({ MyVenuePricingInclusion: new Error('down') });
    expect(await screen.findByText('Could not load the pricing settings. Please try again.')).toBeTruthy();
    expect(screen.queryByTestId('host-pricing-inclusion')).toBeNull();
  });
});
