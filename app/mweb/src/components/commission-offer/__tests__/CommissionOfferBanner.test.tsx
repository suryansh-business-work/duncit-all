import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';
import CommissionOfferBanner from '../CommissionOfferBanner';
import { MY_COMMISSION_OFFERS } from '../queries';

vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useDateFormat: () => ({ formatDate: (iso: string) => iso.slice(0, 10) }),
}));

const offer = (over: Record<string, unknown> = {}) => ({
  __typename: 'MyCommissionOffer',
  id: 'm1',
  kind: 'HOST',
  venue_id: null,
  venue_name: '',
  name: 'Diwali zero commission',
  description: 'Our thank-you',
  discount_pct: 100,
  components: ['PLATFORM_FEE', 'HOST_COMMISSION'],
  pods_limit: 5,
  pods_left: 4,
  starts_at: '2026-12-01T00:00:00.000Z',
  ends_at: '2026-12-31T00:00:00.000Z',
  state: 'RUNNING',
  ...over,
});

const answer = (result: object) => ({ request: { query: MY_COMMISSION_OFFERS }, ...result });
const setup = (mock: object, props: { kind: 'HOST' | 'VENUE'; venueId?: string }) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[mock] as never}>
      <CommissionOfferBanner {...props} />
    </MockedProvider>,
  );

describe('CommissionOfferBanner', () => {
  it('tells a host what Duncit does not charge, on how many pods and until when', async () => {
    const rows = [offer(), offer({ id: 'm2', kind: 'VENUE', venue_id: 'v1', name: 'Venue week' })];
    setup(answer({ result: { data: { myCommissionOffers: rows } } }), { kind: 'HOST' });
    const row = await screen.findByTestId('commission-offer-banner-row');
    expect(row).toHaveTextContent('Diwali zero commission');
    expect(row).toHaveTextContent('No Duncit commission: no platform fee and host commission on your next 4 pods. It is applied on its own.');
    expect(row).toHaveTextContent('Our thank-you');
    expect(row).toHaveTextContent('4 of 5 pods left · Ends 2026-12-31');
    expect(screen.queryByText('Venue week')).toBeNull();
  });

  it('shows a venue only its own offers, and when one starts', async () => {
    const mine = { kind: 'VENUE', venue_id: 'v1', venue_name: 'Arena', discount_pct: 40, pods_left: 1, description: '', components: ['VENUE_COMMISSION'], state: 'SCHEDULED' };
    const rows = [offer(mine), offer({ id: 'm3', kind: 'VENUE', venue_id: 'v2', name: 'Elsewhere' })];
    setup(answer({ result: { data: { myCommissionOffers: rows } } }), { kind: 'VENUE', venueId: 'v1' });
    const row = await screen.findByTestId('commission-offer-banner-row');
    expect(row).toHaveTextContent('40% off Duncit’s venue commission on the next pod at Arena.');
    expect(row).toHaveTextContent('Starts 2026-12-01');
    expect(screen.queryByText('Elsewhere')).toBeNull();
  });

  it('shows nothing without an offer, and nothing when the read fails', async () => {
    const { container, unmount } = setup(answer({ result: { data: { myCommissionOffers: [] } } }), { kind: 'HOST' });
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    unmount();
    const failed = setup(answer({ error: new Error('offline') }), { kind: 'HOST' });
    await waitFor(() => expect(failed.container).toBeEmptyDOMElement());
  });
});
