import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { FoodBeforePay } from '@/components/details/venue-food/FoodBeforePay';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useLegalUrls', () => ({
  useLegalUrls: () => ({ privacyUrl: 'https://example.test/privacy', termsUrl: '' }),
}));

const request = graphqlRequest as unknown as jest.Mock;
const seller = {
  venue_name: 'Dek Cafe',
  venue_address: 'Lucknow',
  venue_gstin: '',
  venue_fssai: '',
  booked_through: 'Duncit Co',
  booked_through_address: '',
  support_email: 'help@example.test',
  support_phone: '',
};

beforeEach(() => {
  jest.clearAllMocks();
  request.mockImplementation((_document: unknown, variables?: { venueId: string }) =>
    Promise.resolve(variables ? { foodSellerTerms: seller } : { grievanceOfficer: {} }),
  );
});

describe('FoodBeforePay', () => {
  it('names the seller, says the refund rule and opens the privacy policy', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<FoodBeforePay venueId="v1" gstCharged />);
    expect(await screen.findByText('Dek Cafe, Lucknow')).toBeTruthy();
    expect(screen.getByTestId('food-before-pay-noCancel')).toHaveTextContent(
      /You cannot cancel an order once you have paid\./,
    );
    expect(screen.queryByTestId('food-before-pay-noGst')).toBeNull();
    fireEvent.press(screen.getByTestId('food-before-pay-privacy-link'));
    expect(open).toHaveBeenCalledWith('https://example.test/privacy');
  });

  it('logs a failed read and still gives the rules', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined as never);
    request.mockRejectedValue(new Error('down'));
    renderWithProviders(<FoodBeforePay venueId="v1" gstCharged={false} />);
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('food-seller-terms', 'load', expect.anything()),
    );
    expect(screen.getByTestId('food-before-pay-noGst')).toBeTruthy();
    expect(screen.queryByTestId('food-before-pay-seller')).toBeNull();
  });
});
