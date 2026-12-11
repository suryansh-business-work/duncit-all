import { screen } from '@testing-library/react-native';

import { PaymentDetails } from '@/components/details/PodAccordions/PaymentDetails';
import { renderWithProviders } from '@/utils/test-utils';

describe('PaymentDetails (pod page)', () => {
  it('shows the GST inside the seat price while GST is charged', () => {
    renderWithProviders(<PaymentDetails amount={1180} isFree={false} gstPct={18} currency="₹" />);
    expect(screen.getByText('GST (18%)')).toBeOnTheScreen();
    expect(screen.getByText('₹180.00')).toBeOnTheScreen();
    expect(screen.getByText('₹1180.00')).toBeOnTheScreen();
    expect(screen.getByText('Price is inclusive of GST.')).toBeOnTheScreen();
  });

  it('shows only the seat price while no GST is charged (mWeb twin)', () => {
    renderWithProviders(<PaymentDetails amount={1180} isFree={false} gstPct={0} currency="₹" />);
    expect(screen.queryByTestId('pod-payment-gst-row')).toBeNull();
    expect(screen.queryByText(/GST/)).toBeNull();
    expect(screen.getByText('₹1180.00')).toBeOnTheScreen();
  });

  it('says a free pod is free to join', () => {
    renderWithProviders(<PaymentDetails amount={0} isFree gstPct={18} currency="₹" />);
    expect(screen.getByText('This pod is free to join. No payment required.')).toBeOnTheScreen();
    expect(screen.queryByText(/GST/)).toBeNull();
  });
});
