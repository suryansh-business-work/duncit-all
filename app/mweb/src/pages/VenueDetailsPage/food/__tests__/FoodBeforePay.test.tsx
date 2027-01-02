import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { auth } from '@duncit/auth-tokens';
import { FOOD_SELLER_TERMS_SDL } from '@duncit/utils';
import { describe, expect, it } from 'vitest';
import FoodBeforePay from '../FoodBeforePay';

const seller = {
  venue_name: 'Dek Cafe',
  venue_address: 'Lucknow',
  venue_gstin: '09AAAAA0000A1Z5',
  venue_fssai: '',
  booked_through: 'Duncit Co',
  booked_through_address: '',
  support_email: 'help@example.test',
  support_phone: '',
};

describe('FoodBeforePay', () => {
  it('names the seller and says the refund rule and what the details are used for', async () => {
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: gql(FOOD_SELLER_TERMS_SDL), variables: { venueId: 'v1' } },
            result: { data: { foodSellerTerms: seller } },
          },
        ]}
      >
        <FoodBeforePay venueId="v1" gstCharged />
      </MockedProvider>,
    );
    expect(await screen.findByTestId('food-before-pay-seller')).toHaveTextContent('Dek Cafe, Lucknow, GSTIN 09AAAAA0000A1Z5');
    expect(screen.getByTestId('food-before-pay-venueCancel')).toHaveTextContent('you get the full amount back');
    expect(screen.queryByTestId('food-before-pay-noGst')).toBeNull();
    expect(screen.getByTestId('food-before-pay-privacy')).toHaveTextContent('name and mobile number');
    expect(screen.getByTestId('food-before-pay-privacy-link')).toHaveAttribute('href', auth.legal.privacyUrl);
  });

  it('still gives the rules when the seller cannot be read', () => {
    render(
      <MockedProvider mocks={[]}>
        <FoodBeforePay venueId="v1" gstCharged={false} />
      </MockedProvider>,
    );
    expect(screen.getByTestId('food-before-pay-noGst')).toHaveTextContent('No GST is charged on this order.');
    expect(screen.queryByTestId('food-before-pay-seller')).toBeNull();
  });
});
