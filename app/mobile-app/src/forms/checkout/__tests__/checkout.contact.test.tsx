import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CheckoutForm } from '@/forms/checkout';
import { useMeStore, type MeData } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const signedInAs = (me: Record<string, unknown>) =>
  useMeStore.setState({ data: { me: me as unknown as MeData['me'] } });

const buyer = { name: 'Riya Sharma', email: '', phone_extension: '+91', phone_number: '' };

const address = {
  line1: '12 Main Street',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
};

const pay = () => fireEvent.press(screen.getByTestId('checkout-submit'));

beforeEach(() => {
  mockNavigate.mockClear();
  useMeStore.setState({ data: undefined });
});

describe('who may pay', () => {
  it.each([
    ['a verified email and no phone', { is_email_verified: true }],
    ['a verified WhatsApp number and no email', { whatsapp_verified_at: '2026-12-01' }],
  ])('lets an account with %s through', (_label, me) => {
    signedInAs(me);
    renderWithProviders(<CheckoutForm onSubmit={jest.fn()} />);
    expect(screen.queryByTestId('checkout-requirements')).toBeNull();
    expect(screen.getByTestId('checkout-submit')).not.toBeDisabled();
  });

  it('holds back an account with nothing proved and sends it to the profile', () => {
    signedInAs({ is_email_verified: false, whatsapp_verified_at: null });
    renderWithProviders(<CheckoutForm onSubmit={jest.fn()} />);
    expect(screen.getByTestId('checkout-requirements')).toHaveTextContent(
      /A verified email address or WhatsApp number/,
    );
    expect(screen.getByTestId('checkout-submit')).toBeDisabled();
    fireEvent.press(screen.getByTestId('checkout-requirements-action'));
    expect(mockNavigate).toHaveBeenCalledWith('Profile');
  });
});

describe('an account without an email or a phone', () => {
  it('types the receipt address on any checkout and shows no empty phone row', async () => {
    const onSubmit = jest.fn();
    renderWithProviders(
      <CheckoutForm contact={buyer} initialValues={address} onSubmit={onSubmit} />,
    );
    expect(screen.queryByText('Phone')).toBeNull();
    pay();
    await waitFor(() => expect(screen.getByTestId('email-error')).toBeOnTheScreen());
    fireEvent.changeText(screen.getByTestId('field-email'), 'riya@duncit.com');
    pay();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ email: 'riya@duncit.com' });
  });
});

describe('a shipped order', () => {
  const values = { ...address, email: 'riya@duncit.com' };

  it('asks for the courier number and will not pay without it', async () => {
    const onSubmit = jest.fn();
    renderWithProviders(<CheckoutForm shipsParcel initialValues={values} onSubmit={onSubmit} />);
    pay();
    await waitFor(() => expect(screen.getByTestId('delivery_phone-error')).toBeOnTheScreen());
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('field-delivery_phone'), '9876543210');
    pay();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ delivery_phone: '9876543210' });
  });

  it('prefills the number it knows and replaces the read-only phone row', () => {
    renderWithProviders(
      <CheckoutForm
        shipsParcel
        contact={{ ...buyer, phone_number: '9000000000' }}
        initialValues={{ ...values, delivery_phone: '9000000000' }}
        onSubmit={jest.fn()}
      />,
    );
    expect(screen.getByTestId('field-delivery_phone').props.value).toBe('9000000000');
    expect(screen.queryByText('+91 9000000000')).toBeNull();
  });

  it('is not asked for on a checkout that ships nothing', () => {
    renderWithProviders(<CheckoutForm initialValues={values} onSubmit={jest.fn()} />);
    expect(screen.queryByTestId('field-delivery_phone')).toBeNull();
  });
});
