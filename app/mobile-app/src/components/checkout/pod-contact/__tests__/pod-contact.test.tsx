import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CheckoutForm, type CheckoutFormValues } from '@/forms/checkout';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore, type MeData } from '@/stores/me.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockSection = jest.fn();
jest.mock('@/components/account/EmailVerificationSection', () => ({
  EmailVerificationSection: (props: { email: string; onVerified: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    mockSection(props);
    return (
      <Text testID="section-verify" onPress={props.onVerified}>
        {props.email}
      </Text>
    );
  },
}));
jest.mock('@/components/contact-change/ChangeContactSheet', () => ({
  ChangeContactSheet: (props: { channel: string; onClose: () => void; onSaved: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return (
      <>
        <Text testID="change-saved" onPress={props.onSaved}>
          {props.channel}
        </Text>
        <Text testID="change-close" onPress={props.onClose}>
          close
        </Text>
      </>
    );
  },
}));

const request = graphqlRequest as jest.Mock;
const refetch = jest.fn(async () => undefined);
const onSubmit = jest.fn();

const account = (over: Record<string, unknown> = {}) =>
  useMeStore.setState({
    refetch,
    data: {
      me: {
        email: 'riya@duncit.com',
        is_email_verified: true,
        whatsapp_extension: '+91',
        whatsapp_number: '9876543210',
        whatsapp_verified_at: null,
        ...over,
      },
    } as unknown as MeData,
  });

const values: Partial<CheckoutFormValues> = {
  full_name: 'Riya Sharma',
  email: 'riya@duncit.com',
};

function renderPod(props: Partial<Parameters<typeof CheckoutForm>[0]> = {}) {
  return renderWithProviders(
    <CheckoutForm pod initialValues={values} onSubmit={onSubmit} {...props} />,
  );
}

function fillBilling() {
  fireEvent.changeText(screen.getByTestId('field-line1'), '12 Main Street');
  fireEvent.changeText(screen.getByTestId('field-city'), 'Pune');
  fireEvent.changeText(screen.getByTestId('field-state'), 'Maharashtra');
  fireEvent.changeText(screen.getByTestId('field-pincode'), '411001');
}

const pay = async () => {
  await act(async () => {
    fireEvent.press(screen.getByTestId('checkout-submit'));
  });
};
const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

const sentAnswer = {
  requestMyNumberVerificationOtp: {
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    resend_after_seconds: 0,
    test_code: '123456',
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  account();
});

describe('pod checkout — the contact a ticket goes to', () => {
  it('says the verified address and asks about WhatsApp once, at Pay', async () => {
    renderPod();
    fillBilling();
    expect(screen.getByText('Your ticket will come on email')).toBeTruthy();
    expect(screen.getByTestId('pod-ticket-email')).toHaveTextContent(/riya@duncit\.com/);
    expect(screen.queryByTestId('pod-ticket-whatsapp')).toBeNull();

    await pay();
    await waitFor(() => expect(screen.getByTestId('pod-whatsapp-yes')).toBeTruthy());
    expect(screen.getByTestId('pod-whatsapp-number')).toHaveTextContent('+91 9876543210');
    expect(onSubmit).not.toHaveBeenCalled();

    await press('pod-whatsapp-no');
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ line1: '12 Main Street' }));
    expect(screen.getByText(/Ticket will go by email only/)).toBeTruthy();
    expect(screen.queryByTestId('pod-want-whatsapp')).toBeNull();

    // Answered: the next press pays straight away.
    await pay();
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('pod-whatsapp-yes')).toBeNull();
  });

  it('shows that payment is opening after "email only"', async () => {
    const view = renderPod();
    fillBilling();
    await pay();
    await press('pod-whatsapp-no');
    expect(screen.queryByTestId('pod-opening-payment')).toBeNull();
    view.rerender(<CheckoutForm pod loading initialValues={values} onSubmit={onSubmit} />);
    expect(screen.getByTestId('pod-opening-payment')).toHaveTextContent('Opening secure payment…');
  });

  it('drops the waiting payment when the question is closed unanswered', async () => {
    renderPod();
    fillBilling();
    await pay();
    await press('pod-contact-sheet-backdrop');
    expect(screen.queryByTestId('pod-whatsapp-yes')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('lists both, and pays without asking, when WhatsApp is verified too', async () => {
    account({ whatsapp_verified_at: '2026-01-01T00:00:00Z' });
    renderPod();
    expect(screen.getByText('Your ticket will come on email and WhatsApp')).toBeTruthy();
    expect(screen.getByTestId('pod-ticket-email')).toHaveTextContent(/riya@duncit\.com/);
    expect(screen.getByTestId('pod-ticket-whatsapp')).toHaveTextContent(/\+91 9876543210/);
    fillBilling();
    await pay();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pod-want-whatsapp')).toBeNull();
  });

  it('pays a ticket that goes to WhatsApp alone, asking for the address the bill needs', async () => {
    account({ email: null, is_email_verified: false, whatsapp_verified_at: '2026-01-01' });
    renderPod({
      initialValues: { full_name: 'Riya Sharma', email: '' },
      contact: { name: 'Riya Sharma', email: '', phone_extension: '+91', phone_number: '' },
    });
    expect(screen.getByText('Your ticket will come on WhatsApp')).toBeTruthy();
    expect(screen.getByTestId('pod-ticket-whatsapp')).toHaveTextContent(/\+91 9876543210/);
    expect(screen.queryByTestId('pod-ticket-email')).toBeNull();
    fillBilling();
    fireEvent.changeText(screen.getByTestId('field-email'), 'riya@duncit.com');
    await pay();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ email: 'riya@duncit.com' }));
  });

  it('blanks a missing address or number rather than printing it', () => {
    account({ email: null });
    const view = renderPod();
    expect(screen.getByTestId('pod-ticket-email')).not.toHaveTextContent(/null|undefined/);
    view.unmount();
    account({
      is_email_verified: false,
      whatsapp_verified_at: '2026-01-01',
      whatsapp_extension: null,
      whatsapp_number: null,
    });
    renderPod();
    expect(screen.getByTestId('pod-ticket-whatsapp')).not.toHaveTextContent(/null|undefined/);
  });

  it('claims nothing while the account is loading', async () => {
    useMeStore.setState({ data: undefined });
    renderPod();
    expect(screen.queryByTestId('pod-ticket-card')).toBeNull();
    expect(screen.queryByTestId('pod-contact-needed')).toBeNull();
    fillBilling();
    await pay();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('pod checkout — proving WhatsApp', () => {
  beforeEach(() => {
    request.mockImplementation(async (_document, variables: { otp?: string }) => {
      if (variables.otp === undefined) return sentAnswer;
      if (variables.otp === '000000') throw new Error('That code is wrong');
      return { confirmMyNumberVerificationOtp: { type: 'WHATSAPP', status: 'VERIFIED' } };
    });
  });

  const typeCode = async (code: string) => {
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('field-otp'), code);
    });
  };

  it('sends a code to the number on the account, then pays once it is right', async () => {
    renderPod();
    fillBilling();
    await pay();
    await press('pod-whatsapp-yes');
    await waitFor(() => expect(screen.getByTestId('code-test')).toBeTruthy());
    expect(screen.getByText('Enter the code we sent to +91 9876543210 on WhatsApp.')).toBeTruthy();

    await typeCode('000000');
    expect(screen.getByTestId('code-error')).toHaveTextContent('That code is wrong');
    expect(onSubmit).not.toHaveBeenCalled();

    await typeCode('111111');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByTestId('code-entry')).toBeNull();
  });

  it('can be resent, and says why a send was refused', async () => {
    request.mockRejectedValueOnce(new Error('Too many codes'));
    renderPod();
    await press('pod-want-whatsapp');
    await waitFor(() =>
      expect(screen.getByTestId('code-error')).toHaveTextContent('Too many codes'),
    );
    expect(screen.queryByTestId('code-test')).toBeNull();

    request.mockResolvedValueOnce({
      requestMyNumberVerificationOtp: {
        ...sentAnswer.requestMyNumberVerificationOtp,
        test_code: null,
      },
    });
    await press('code-resend');
    expect(screen.queryByTestId('code-error')).toBeNull();
    expect(screen.queryByTestId('code-test')).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('can move to another number, and takes one when the account has none', async () => {
    renderPod();
    await press('pod-want-whatsapp');
    await press('pod-change-whatsapp');
    expect(screen.getByTestId('change-saved')).toHaveTextContent('WHATSAPP');
    await press('change-close');
    expect(screen.queryByTestId('change-saved')).toBeNull();

    act(() => {
      account({ whatsapp_number: null, whatsapp_extension: null });
    });
    await press('pod-want-whatsapp');
    await press('change-saved');
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByTestId('change-saved')).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks with no number to show when the account holds none', async () => {
    account({ whatsapp_number: null, whatsapp_extension: null });
    renderPod();
    fillBilling();
    await pay();
    expect(screen.getByTestId('pod-whatsapp-yes')).toBeTruthy();
    expect(screen.queryByTestId('pod-whatsapp-number')).toBeNull();
  });
});

describe('pod checkout — nothing proved yet', () => {
  it('holds Pay and offers both ways to prove a contact', async () => {
    account({ is_email_verified: false });
    renderPod();
    expect(screen.getByText('One step before you pay')).toBeTruthy();
    expect(screen.getByTestId('checkout-submit').props['aria-disabled']).toBe(true);

    await press('pod-verify-email');
    expect(mockSection).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'riya@duncit.com', verified: false, autoSend: true }),
    );
    await press('section-verify');
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByTestId('section-verify')).toBeNull();

    request.mockResolvedValue(sentAnswer);
    await press('pod-verify-whatsapp');
    expect(screen.getByTestId('code-entry')).toBeTruthy();
  });

  it('takes an address when the account has none', async () => {
    account({ email: null, is_email_verified: false });
    renderPod();
    await press('pod-verify-email');
    expect(screen.getByTestId('change-saved')).toHaveTextContent('EMAIL');
  });
});
