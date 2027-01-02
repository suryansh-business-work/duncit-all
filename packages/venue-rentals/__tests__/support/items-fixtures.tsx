/** What the rented-items suites share: a saved venue, the caps and the mocked answers. */
import { gql } from '@apollo/client';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ADMIN_CATEGORIES } from '@duncit/category';
import { SET_VENUE_RENTAL_DEPOSIT_GST_MUTATION, type RentalItemsConfig, type RentalsVenue } from '@duncit/utils';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { OWNER_RENTAL_ITEMS, RENTAL_ITEMS_CONFIG, UPDATE_VENUE_RENTALS } from '../../src/documents';
import VenueRentalItems, { type VenueRentalItemsProps } from '../../src/items/VenueRentalItems';

export const PREFIX = 'partners-app-venue-rental-items';
export const PHOTOS = ['https://img.test/a.jpg', 'https://img.test/b.jpg'];

export const config: RentalItemsConfig = {
  rental_units: ['SLOT', 'HOUR'],
  rental_item_limit: 2,
  rental_image_limit: 4,
  rental_rate_max: 5000,
  rental_deposit_max: 10000,
  rental_stock_max: 100,
  rental_per_guest_max: 10,
  rental_terms_max: 200,
  rental_category_limit: 3,
};

export const venue = (over: Partial<RentalsVenue> = {}): RentalsVenue => ({
  id: 'v1',
  venue_name: 'Blue Tokai',
  status: 'APPROVED',
  offers_rentals: true,
  rental_terms_html: '<p>Handle with care</p>',
  rental_deposit_gst: false,
  rental_items: [
    {
      id: 'i1',
      name: 'Racket',
      description: 'Yonex',
      images: PHOTOS,
      unit: 'SLOT',
      rate: 50,
      deposit: 100,
      stock: 5,
      per_guest_limit: 2,
      is_available: true,
      categories: [
        {
          super_category_id: 's1',
          category_id: 'c1',
          sub_category_id: 'sub1',
          super_category_name: 'Sports',
          category_name: 'Racquet',
          sub_category_name: 'Badminton',
        },
      ],
    },
  ],
  ...over,
});

/** What an unchanged form of `venue()` sends. */
const savedItem = {
  id: 'i1',
  name: 'Racket',
  description: 'Yonex',
  images: PHOTOS,
  unit: 'SLOT',
  rate: 50,
  deposit: 100,
  stock: 5,
  per_guest_limit: 2,
  is_available: true,
  categories: [{ super_category_id: 's1', category_id: 'c1', sub_category_id: 'sub1' }],
};

export const saveRequest = (item: Partial<typeof savedItem> = {}, offers = true, terms = '<p>Handle with care</p>') => ({
  query: UPDATE_VENUE_RENTALS,
  variables: {
    venue_id: 'v1',
    input: { offers_rentals: offers, rental_terms_html: terms, rental_items: [{ ...savedItem, ...item }] },
  },
});

const category = (id: string, name: string, level: string, parent_id: string | null) => ({
  id,
  name,
  slug: name.toLowerCase(),
  level,
  parent_id,
  min_pax: null,
});

export const categoriesMock: MockedResponse = {
  request: { query: ADMIN_CATEGORIES },
  result: {
    data: {
      categories: [
        category('s1', 'Sports', 'SUPER', null),
        category('c1', 'Racquet', 'CATEGORY', 's1'),
        category('sub1', 'Badminton', 'SUB', 'c1'),
      ],
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

export const ownerMock = (data: RentalsVenue | null): MockedResponse => ({
  request: { query: OWNER_RENTAL_ITEMS, variables: { venue_id: 'v1' } },
  result: { data: { myVenue: data } },
});

export const configMock = (over: Partial<RentalItemsConfig> = {}): MockedResponse => ({
  request: { query: RENTAL_ITEMS_CONFIG },
  result: { data: { venueRegistrationConfig: { ...config, ...over } } },
});

export const gstRequest = {
  query: gql(SET_VENUE_RENTAL_DEPOSIT_GST_MUTATION),
  variables: { venue_id: 'v1', charge_gst: true },
};

export const mount = (mocks: MockedResponse[], props: Partial<VenueRentalItemsProps> = {}) =>
  render(
    <MockedProvider mocks={[categoriesMock, ...mocks]}>
      <VenueRentalItems venueId="v1" surface="partners-app" mode="owner" {...props} />
    </MockedProvider>,
  );

export const form = () => screen.findByTestId(`${PREFIX}-form`);
export const saveButton = () => screen.getByTestId(`${PREFIX}-save`);
export const type = (role: 'textbox' | 'spinbutton', name: string, value: string) =>
  fireEvent.change(screen.getByRole(role, { name }), { target: { value } });

export const notices: Array<{ message: string; severity: string }> = [];
const record = (event: Event) => {
  const { message, severity } = (event as CustomEvent<{ message: string; severity: string }>).detail;
  notices.push({ message, severity });
};

/** Call once per suite file: collects every toast the editor raises. */
export function recordNotices() {
  beforeEach(() => {
    notices.length = 0;
    globalThis.addEventListener('duncit:notify', record);
  });
  afterEach(() => {
    globalThis.removeEventListener('duncit:notify', record);
  });
}
