import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { CheckoutDisclosures } from '@/components/booking-terms/CheckoutDisclosures';
import { GrievanceContact } from '@/components/booking-terms/GrievanceContact';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useLegalUrls', () => ({
  useLegalUrls: () => ({ privacyUrl: 'https://example.test/privacy', termsUrl: '' }),
}));

const request = graphqlRequest as unknown as jest.Mock;
const officer = { name: 'Officer A', designation: '', email: 'o@example.test', phone: '' };

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({ grievanceOfficer: officer });
});

describe('CheckoutDisclosures', () => {
  it('names the officer with a way to complain, and says the total includes GST', async () => {
    renderWithProviders(<CheckoutDisclosures gstCharged />);
    expect(await screen.findByText('Officer A, o@example.test')).toBeTruthy();
    expect(screen.getByTestId('pay-total-note')).toHaveTextContent(/It includes GST\./);
    fireEvent.press(screen.getByTestId('pay-grievance-link'));
    expect(mockNavigate).toHaveBeenCalledWith('Grievance');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    fireEvent.press(screen.getByTestId('pay-privacy-link'));
    expect(open).toHaveBeenCalledWith('https://example.test/privacy');
  });

  it('says no GST is charged, and logs a failed officer read', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined as never);
    request.mockRejectedValue(new Error('down'));
    renderWithProviders(<CheckoutDisclosures gstCharged={false} />);
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('grievance-contact', 'load', expect.anything()),
    );
    expect(screen.getByTestId('pay-total-note')).toHaveTextContent(/No GST is charged\./);
    expect(screen.queryByTestId('pay-grievance')).toBeNull();
  });

  it('gives the contact alone inside a dialog', async () => {
    renderWithProviders(<GrievanceContact />);
    expect(await screen.findByTestId('pay-grievance')).toBeTruthy();
    expect(screen.queryByTestId('pay-grievance-link')).toBeNull();
  });
});
