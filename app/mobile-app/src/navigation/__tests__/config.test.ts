import { linking } from '@/navigation/linking';
import { consumePendingBooking } from '@/navigation/pendingBooking';
import { TAB_CONFIG } from '@/navigation/tabs';
import { useAuthStore } from '@/stores/auth.store';
import { loadWebFonts } from '@/services/web-fonts';

jest.mock('expo-linking', () => ({ createURL: (path: string) => `duncit://${path}` }));

const stateFor = (path: string) => linking.getStateFromPath?.(path, linking.config);
const routeNames = (path: string) => stateFor(path)?.routes.map((r) => r.name);

describe('navigation + web-fonts config', () => {
  afterEach(() => {
    useAuthStore.setState({ token: null, surveyCompleted: true });
    consumePendingBooking();
  });

  it('defines the five tabs and the linking screen map', () => {
    expect(TAB_CONFIG.map((t) => t.name)).toEqual([
      'HomeTab',
      'Explore',
      'Clubs',
      'Venues',
      'Cart',
    ]);
    expect(linking.config?.screens).toHaveProperty('Home');
    // The account drawer is a routable overlay at /menu.
    expect(linking.config?.screens).toHaveProperty('Menu', 'menu');
    // Booking deep link from the receipt email (mWeb's /booking/:bookingId).
    expect(linking.config?.screens).toHaveProperty('Booking', 'booking/:bookingId');
  });

  it('loadWebFonts is a no-op on native', () => {
    expect(() => loadWebFonts()).not.toThrow();
  });

  it('routes an authenticated booking link straight to the Booking screen', () => {
    useAuthStore.setState({ token: 'jwt' });
    expect(routeNames('/booking/bk-1')).toEqual(['Booking']);
    expect(consumePendingBooking()).toBeNull();
  });

  it('parks a signed-out booking link and sends the user to Login', () => {
    expect(routeNames('/booking/bk-1')).toEqual(['Login']);
    expect(consumePendingBooking()).toBe('bk-1');
  });

  it('parks a booking link for a signed-in user with the survey still pending', () => {
    // The Booking screen is not in the rendered stack mid-survey either, so the
    // link has to be parked and replayed — not dropped by React Navigation.
    useAuthStore.setState({ token: 'jwt', surveyCompleted: false });
    expect(routeNames('/booking/bk-2')).toEqual(['Survey']);
    expect(consumePendingBooking()).toBe('bk-2');
  });

  it('opens the venue food links on mWeb’s exact paths', () => {
    const dish = stateFor('/venue/v1/food/dish-9')?.routes[0];
    expect(dish).toMatchObject({
      name: 'VenueFoodItem',
      params: { venueId: 'v1', itemId: 'dish-9' },
    });
    expect(routeNames('/food-orders')).toEqual(['MyFoodOrders']);
    // A table sticker's QR lands on the venue with its table.
    expect(stateFor('/venue/v1?table=5')?.routes[0]).toMatchObject({
      name: 'VenueDetails',
      params: { venueId: 'v1', table: '5' },
    });
  });

  it('opens the published host and venue page links on their screens, never NotFound', () => {
    // Exactly what a HOST_PAGE share link redirects to, tracking tags and all.
    const host = stateFor(
      '/hosts/asha-rao?utm_source=direct_link_share&utm_medium=referral&utm_campaign=host_page_shares&dl=AbC12345&dlc=c1&dls=1',
    )?.routes[0];
    expect(host).toMatchObject({ name: 'HostPage', params: { handle: 'asha-rao' } });
    // Links minted before handles existed carry the user id instead.
    expect(stateFor('/hosts/6abdf1e6a15f72ff4a13bc3b')?.routes[0]).toMatchObject({
      name: 'HostPage',
      params: { handle: '6abdf1e6a15f72ff4a13bc3b' },
    });
    expect(
      stateFor('/venue/v1?utm_source=direct_link_share&dl=AbC12345&dls=1')?.routes[0],
    ).toMatchObject({
      name: 'VenueDetails',
      params: { venueId: 'v1' },
    });
    expect(routeNames('/hosts/asha-rao')).not.toContain('NotFound');
  });

  it('opens the review links on mWeb’s exact paths, never NotFound', () => {
    // What a review QR carries: the placement and its own reference.
    expect(stateFor('/review/v1?src=TABLE&ref=t5')?.routes[0]).toMatchObject({
      name: 'VenueReviewLanding',
      params: { venueId: 'v1', src: 'TABLE', ref: 't5' },
    });
    expect(stateFor('/venue/v1/feedback')?.routes[0]).toMatchObject({
      name: 'VenueFeedback',
      params: { venueId: 'v1' },
    });
    expect(routeNames('/venue-feedback')).toEqual(['VenueFeedbackHistory']);
    // The venue page itself is untouched by the feedback path beside it.
    expect(routeNames('/venue/v1')).toEqual(['VenueDetails']);
    // Signed out, a review link still opens its page (both buttons work signed out).
    expect(routeNames('/review/v1')).toEqual(['VenueReviewLanding']);
    expect(consumePendingBooking()).toBeNull();
  });

  it('leaves non-booking paths alone while signed out', () => {
    expect(routeNames('/pod-history')).toEqual(['PodHistory']);
    expect(consumePendingBooking()).toBeNull();
  });
});
