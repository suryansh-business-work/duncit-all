import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { createFieldErrorRegistry, FormPageScroll } from '@/components/Field';
import { CheckoutForm } from '@/forms/checkout';
import type { CheckoutFormValues } from '@/forms/checkout';
import { renderWithProviders } from '@/utils/test-utils';

// The requirements card under the form links to the profile, so the form needs
// a navigator in reach.
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

// Contact is now read-only — it must be prefilled via initialValues, not typed.
const contact: Partial<CheckoutFormValues> = {
  full_name: 'Riya Sharma',
  email: 'riya@duncit.com',
  phone_extension: '+91',
  phone_number: '9876543210',
};

function fillBilling() {
  fireEvent.changeText(screen.getByTestId('field-line1'), '12 Main Street');
  fireEvent.changeText(screen.getByTestId('field-city'), 'Pune');
  fireEvent.changeText(screen.getByTestId('field-state'), 'Maharashtra');
  fireEvent.changeText(screen.getByTestId('field-pincode'), '411001');
}

describe('CheckoutForm', () => {
  it('renders the read-only contact summary + billing sections', () => {
    renderWithProviders(<CheckoutForm initialValues={contact} onSubmit={jest.fn()} />);
    expect(screen.getByTestId('checkout-contact-summary')).toBeOnTheScreen();
    expect(screen.getByText('Riya Sharma')).toBeOnTheScreen();
    expect(screen.getByText('+91 9876543210')).toBeOnTheScreen();
    expect(screen.getByText('To change these, edit your profile.')).toBeOnTheScreen();
    // The contact fields are no longer editable inputs.
    expect(screen.queryByTestId('field-full_name')).toBeNull();
    expect(screen.getByTestId('field-line1')).toBeOnTheScreen();
    expect(screen.getByTestId('field-billing_email')).toBeOnTheScreen();
  });

  it('prefers the resolved profile contact over the form prefill', () => {
    renderWithProviders(
      <CheckoutForm
        initialValues={contact}
        contact={{
          name: 'Neha Verma',
          email: 'neha@d.com',
          phone_extension: '+91',
          phone_number: '9000000000',
        }}
        onSubmit={jest.fn()}
      />,
    );
    expect(screen.getByText('Neha Verma')).toBeOnTheScreen();
    expect(screen.getByText('neha@d.com')).toBeOnTheScreen();
    expect(screen.getByText('+91 9000000000')).toBeOnTheScreen();
    // The form prefill name is superseded by the loaded profile.
    expect(screen.queryByText('Riya Sharma')).toBeNull();
  });

  it('shows a spinner in the contact card while the profile is still loading', () => {
    renderWithProviders(
      <CheckoutForm initialValues={contact} contactLoading onSubmit={jest.fn()} />,
    );
    expect(screen.getByTestId('checkout-contact-loading')).toBeOnTheScreen();
    expect(screen.queryByText('Riya Sharma')).toBeNull();
  });

  it('scrolls to the first missing field when Pay is refused', async () => {
    const registry = createFieldErrorRegistry();
    const showFirst = jest.spyOn(registry, 'showFirst');
    renderWithProviders(
      <FormPageScroll registry={registry}>
        <CheckoutForm initialValues={contact} addressRequired onSubmit={jest.fn()} />
      </FormPageScroll>,
    );
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(showFirst).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('line1-error')).toBeOnTheScreen();
  });

  it('blocks submit on invalid billing details when an address is required', async () => {
    const onSubmit = jest.fn();
    renderWithProviders(
      <CheckoutForm initialValues={contact} addressRequired onSubmit={onSubmit} />,
    );
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('line1-error')).toBeOnTheScreen());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('requires the billing address by default', async () => {
    const onSubmit = jest.fn();
    renderWithProviders(<CheckoutForm initialValues={contact} onSubmit={onSubmit} />);
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(screen.getByTestId('line1-error')).toBeOnTheScreen());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('pays with the saved main address instead of a typed one', async () => {
    const onSubmit = jest.fn();
    renderWithProviders(
      <CheckoutForm
        initialValues={contact}
        mainAddress={{
          line1: '9 Palm Road',
          line2: '',
          landmark: '',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411001',
          country: 'India',
        }}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.press(screen.getByTestId('billing-same-as-main'));
    expect(screen.getByTestId('billing-main-summary')).toHaveTextContent(/9 Palm Road/);
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ same_as_main: true, line1: '' });
    expect(screen.queryByTestId('line1-error')).toBeNull();
  });

  it('submits valid details and toggles save-as-main + simulate', async () => {
    const onSubmit = jest.fn();
    renderWithProviders(<CheckoutForm initialValues={contact} onSubmit={onSubmit} />);
    fillBilling();
    fireEvent.press(screen.getByTestId('billing-save-as-main'));
    fireEvent.press(screen.getByTestId('simulate-failure'));
    fireEvent.press(screen.getByTestId('checkout-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      full_name: 'Riya Sharma',
      line1: '12 Main Street',
      save_as_main: true,
      simulate_failure: true,
      has_gstin: false,
    });
  });

  it('renders an error message + loading label', () => {
    renderWithProviders(
      <CheckoutForm onSubmit={jest.fn()} errorMessage="Payment failed" loading />,
    );
    expect(screen.getByTestId('checkout-error')).toHaveTextContent('Payment failed');
    expect(screen.getByTestId('checkout-submit')).toBeOnTheScreen();
  });

  it('hides the simulate toggle in live (Razorpay) mode', () => {
    renderWithProviders(<CheckoutForm onSubmit={jest.fn()} dummyMode={false} />);
    expect(screen.queryByTestId('simulate-failure')).toBeNull();
    expect(screen.getByTestId('checkout-pay-bar')).toHaveTextContent(
      /Payments secured by Razorpay\. Receipt and invoice/,
    );
  });

  it('promises no emailed invoice where the caller says there is none (gift cards)', () => {
    renderWithProviders(
      <CheckoutForm onSubmit={jest.fn()} dummyMode={false} receiptNote={false} />,
    );
    expect(screen.getByTestId('checkout-pay-bar')).not.toHaveTextContent(/Receipt and invoice/);
  });
});
