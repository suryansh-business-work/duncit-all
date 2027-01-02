import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { createFieldErrorRegistry, FormPageScroll } from '@/components/Field';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { CheckoutForm, type CheckoutFormProps } from '@/forms/checkout/checkout.form';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));

const buyer = {
  full_name: 'Riya Sharma',
  email: 'riya@duncit.com',
  phone_extension: '+91',
  phone_number: '9876543210',
  delivery_phone: '9876543210',
};
const address = {
  line1: '12 Main Street',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
};

const show = (props: Partial<CheckoutFormProps> = {}) => {
  const onSubmit = jest.fn();
  renderWithProviders(
    <ScreenFooterProvider>
      <CheckoutForm sheets shipsParcel onSubmit={onSubmit} {...props} />
    </ScreenFooterProvider>,
  );
  return onSubmit;
};

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const pay = () => press('checkout-submit');

describe('CheckoutForm with sheets', () => {
  it('says on each row what will be sent, with the sheets shut', () => {
    show({ initialValues: { ...buyer, ...address }, payNote: 'You agree.' });
    expect(screen.getByTestId('checkout-row-contact-subtitle')).toHaveTextContent(
      'Riya Sharma · riya@duncit.com · +91 9876543210 · 9876543210',
    );
    expect(screen.getByTestId('checkout-row-billing-subtitle')).toHaveTextContent(
      '12 Main Street, Pune, 411001',
    );
    expect(screen.getByTestId('checkout-row-gst-subtitle')).toHaveTextContent(/GSTIN/);
    expect(screen.queryByTestId('field-line1')).toBeNull();
    // What paying agrees to is said under the pinned button.
    expect(screen.getByTestId('checkout-pay-bar')).toHaveTextContent(
      /You agree\. .*Receipt and invoice will be sent after successful payment\./,
    );
  });

  it('names the saved main address, asks no GSTIN without GST, and waits for the profile', () => {
    show({
      initialValues: { ...buyer, same_as_main: true },
      contactLoading: true,
      gstCharged: false,
      mainAddress: { ...address, line2: '', landmark: '', country: 'India' },
    });
    expect(screen.getByTestId('checkout-row-billing-subtitle')).toHaveTextContent(
      'Same as my main address',
    );
    expect(screen.queryByTestId('checkout-row-contact-subtitle')).toBeNull();
    expect(screen.queryByTestId('checkout-row-gst')).toBeNull();
    press('checkout-row-contact');
    expect(screen.getByTestId('checkout-contact-loading')).toBeOnTheScreen();
  });

  it('opens a sheet by hand without taking focus, and closes it', () => {
    show({ initialValues: buyer });
    press('checkout-row-billing');
    expect(screen.getByTestId('field-line1').props.autoFocus).toBe(false);
    press('checkout-sheet-billing-close');
  });

  it('opens the refused sheet on Pay, marks its row and focuses the field', async () => {
    const registry = createFieldErrorRegistry();
    const showFirst = jest.spyOn(registry, 'showFirst');
    const onSubmit = jest.fn();
    renderWithProviders(
      <FormPageScroll registry={registry}>
        <CheckoutForm sheets initialValues={buyer} onSubmit={onSubmit} />
      </FormPageScroll>,
    );
    pay();
    await waitFor(() => expect(screen.getByTestId('line1-error')).toBeOnTheScreen());
    expect(screen.getByTestId('field-line1').props.autoFocus).toBe(true);
    expect(screen.getByTestId('field-city').props.autoFocus).toBe(false);
    expect(screen.getByTestId('checkout-row-billing-subtitle')).toHaveProp('role', 'alert');
    await waitFor(() => expect(showFirst).toHaveBeenCalled());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('focuses the courier number when that is what is missing', async () => {
    show({ initialValues: { ...buyer, ...address, delivery_phone: '' } });
    pay();
    await waitFor(() => expect(screen.getByTestId('delivery_phone-error')).toBeOnTheScreen());
    expect(screen.getByTestId('field-delivery_phone').props.autoFocus).toBe(true);
  });

  it('says in the contact sheet what is wrong with a value it only displays', async () => {
    show({ initialValues: { ...buyer, ...address, full_name: '123' } });
    pay();
    await waitFor(() => expect(screen.getByTestId('checkout-contact-error')).toBeOnTheScreen());
    expect(screen.getByTestId('checkout-row-contact-subtitle')).toHaveProp('role', 'alert');
  });

  it('opens the GST sheet for a wrong GSTIN and focuses it', async () => {
    const onSubmit = show({
      initialValues: { ...buyer, ...address, has_gstin: true, gstin: 'BAD' },
    });
    expect(screen.getByTestId('checkout-row-gst-subtitle')).toHaveTextContent('BAD');
    pay();
    await waitFor(() => expect(screen.getByTestId('gstin-error')).toBeOnTheScreen());
    expect(screen.getByTestId('field-gstin').props.autoFocus).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('pays without opening anything when nothing is wrong', async () => {
    const onSubmit = show({ initialValues: { ...buyer, ...address } });
    pay();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('checkout-sheet-billing')).toBeNull();
  });
});
