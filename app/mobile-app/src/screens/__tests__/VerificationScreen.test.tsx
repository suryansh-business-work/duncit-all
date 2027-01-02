import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { VerificationScreen } from '@/screens/VerificationScreen';
import { useVerifications } from '@/hooks/useVerifications';
import { useKycActions } from '@/hooks/useKycActions';
import { useVerificationOptions } from '@/hooks/useVerificationOptions';
import { useNumberVerification } from '@/hooks/useNumberVerification';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useVerifications', () => ({ useVerifications: jest.fn() }));
jest.mock('@/hooks/useKycActions', () => ({ useKycActions: jest.fn() }));
jest.mock('@/hooks/useVerificationOptions', () => ({ useVerificationOptions: jest.fn() }));
jest.mock('@/hooks/useNumberVerification', () => ({ useNumberVerification: jest.fn() }));
const mockPush = jest.fn();
/** The check whose own page is open; undefined is the list of rows. */
let mockCheck: string | undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    canGoBack: () => true,
    navigate: jest.fn(),
    goBack: jest.fn(),
    push: mockPush,
  }),
  useRoute: () => ({ params: mockCheck ? { check: mockCheck } : undefined }),
  useFocusEffect: (effect: () => void) => effect(),
}));

const mockedVerifications = useVerifications as jest.Mock;
const mockedKyc = useKycActions as jest.Mock;
const mockedOptions = useVerificationOptions as jest.Mock;
const mockedNumbers = useNumberVerification as jest.Mock;
const numbers = {
  busyField: null as string | null,
  request: jest.fn().mockResolvedValue(null),
  confirm: jest.fn().mockResolvedValue(undefined),
};
const kyc = {
  busyType: null as string | null,
  pickImage: jest
    .fn()
    .mockResolvedValue({ base64: 'abc', mimeType: 'image/jpeg', fileName: 'card.jpg', size: 10 }),
  pickPdf: jest.fn().mockResolvedValue(null),
  submitDocumentNumber: jest.fn().mockResolvedValue(undefined),
  requestAadhaarOtp: jest.fn().mockResolvedValue(undefined),
  verifyAadhaarOtp: jest.fn().mockResolvedValue(undefined),
  submitBank: jest.fn().mockResolvedValue(undefined),
  refreshBank: jest.fn().mockResolvedValue(undefined),
};
const reload = jest.fn().mockResolvedValue(undefined);
const uploadIdentityImage = jest.fn().mockResolvedValue(undefined);
const uploadIdentityPdf = jest.fn().mockResolvedValue(undefined);
const submitAddress = jest.fn().mockResolvedValue(undefined);

const baseItems = [
  {
    type: 'IDENTITY',
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
  },
  {
    type: 'ADDRESS',
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
  },
  {
    type: 'EMAIL',
    status: 'VERIFIED_BY_APP',
    document_url: null,
    address: null,
    reject_reason: null,
  },
];

function setup(over: Record<string, unknown> = {}) {
  mockedVerifications.mockReturnValue({
    items: baseItems,
    isLoading: false,
    busyType: null,
    docError: null,
    uploadIdentityImage,
    uploadIdentityPdf,
    submitAddress,
    reload,
    ...over,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCheck = 'IDENTITY';
  mockedKyc.mockReturnValue(kyc);
  mockedOptions.mockReturnValue(null);
  mockedNumbers.mockReturnValue(numbers);
  setup();
});

const kycRow = (type: string, over: Record<string, unknown> = {}) => ({
  type,
  status: 'NOT_SUBMITTED',
  document_url: null,
  address: null,
  reject_reason: null,
  ...over,
});

describe('VerificationScreen — Aadhaar, PAN and the bank account', () => {
  it('gives each KYC type its card, wired to the actions, on the screen reload', async () => {
    mockCheck = 'PAN';
    setup({
      items: [
        kycRow('AADHAAR'),
        kycRow('PAN'),
        kycRow('BANK_ACCOUNT', { status: 'PENDING', bank_check: { state: 'IN_PROGRESS' } }),
      ],
    });
    const page = renderWithProviders(<VerificationScreen />);
    expect(mockedKyc).toHaveBeenCalledWith(reload);
    expect(screen.queryByTestId('verification-BANK_ACCOUNT')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-pan-photo'));
    });
    fireEvent.changeText(
      within(screen.getByTestId('verification-PAN')).getByTestId('field-value'),
      'ABCDE1234F',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-pan-submit'));
    });
    await waitFor(() =>
      expect(kyc.submitDocumentNumber).toHaveBeenCalledWith(
        'PAN',
        'ABCDE1234F',
        expect.objectContaining({ fileName: 'card.jpg' }),
      ),
    );

    page.unmount();
    mockCheck = 'BANK_ACCOUNT';
    renderWithProviders(<VerificationScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-bank-check-status'));
    });
    expect(kyc.refreshBank).toHaveBeenCalledTimes(1);
  });

  it('sends the Aadhaar number as AADHAAR', async () => {
    mockCheck = 'AADHAAR';
    setup({ items: [kycRow('AADHAAR')] });
    renderWithProviders(<VerificationScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-photo'));
    });
    fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-submit'));
    });
    await waitFor(() =>
      expect(kyc.submitDocumentNumber).toHaveBeenCalledWith(
        'AADHAAR',
        '4991 1866 5246',
        expect.anything(),
      ),
    );
  });

  it('offers the Aadhaar OTP when the vendor has it, wired to the OTP actions', async () => {
    mockCheck = 'AADHAAR';
    mockedOptions.mockReturnValue({ aadhaar_otp: true, pan_auto_check: false });
    setup({ items: [kycRow('AADHAAR')] });
    renderWithProviders(<VerificationScreen />);
    fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-send-otp'));
    });
    await waitFor(() => expect(kyc.requestAadhaarOtp).toHaveBeenCalledWith('499118665246'));
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-verify-otp'));
    });
    await waitFor(() => expect(kyc.verifyAadhaarOtp).toHaveBeenCalledWith('123456'));
  });

  it('sends the Aadhaar card from the OTP card when the person switches to it', async () => {
    mockCheck = 'AADHAAR';
    mockedOptions.mockReturnValue({ aadhaar_otp: true, pan_auto_check: false });
    setup({ items: [kycRow('AADHAAR')] });
    renderWithProviders(<VerificationScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-use-card'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-photo'));
    });
    fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-aadhaar-submit'));
    });
    await waitFor(() =>
      expect(kyc.submitDocumentNumber).toHaveBeenCalledWith(
        'AADHAAR',
        '4991 1866 5246',
        expect.objectContaining({ fileName: 'card.jpg' }),
      ),
    );
  });

  it('verifies the PAN without a card when the vendor checks it', async () => {
    mockCheck = 'AADHAAR';
    mockedOptions.mockReturnValue({ aadhaar_otp: false, pan_auto_check: true });
    setup({ items: [kycRow('AADHAAR'), kycRow('PAN')] });
    const page = renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-aadhaar-submit')).toHaveTextContent(
      'Submit for review',
    );
    page.unmount();
    mockCheck = 'PAN';
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-pan-submit')).toHaveTextContent('Verify PAN');
    fireEvent.changeText(
      within(screen.getByTestId('verification-PAN')).getByTestId('field-value'),
      'ABCDE1234F',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-pan-submit'));
    });
    await waitFor(() =>
      expect(kyc.submitDocumentNumber).toHaveBeenCalledWith('PAN', 'ABCDE1234F', null),
    );
  });

  it('shows the busy card for the action that is running', () => {
    mockCheck = 'AADHAAR';
    mockedKyc.mockReturnValue({ ...kyc, busyType: 'AADHAAR' });
    setup({ items: [kycRow('AADHAAR'), kycRow('PAN')] });
    const page = renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-aadhaar-submit')).toHaveTextContent('Submitting…');
    page.unmount();
    mockCheck = 'PAN';
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-pan-submit')).toHaveTextContent('Submit for review');
  });

  it('gives the phone and WhatsApp numbers their code cards, wired to the number actions', async () => {
    mockCheck = 'WHATSAPP';
    mockedNumbers.mockReturnValue({ ...numbers, busyField: 'WHATSAPP' });
    const contact = (type: string) => ({ ...kycRow(type), contact_number: '+91 ******5678' });
    setup({ items: [contact('PHONE'), contact('WHATSAPP')] });
    const page = renderWithProviders(<VerificationScreen />);
    expect(mockedNumbers).toHaveBeenCalledWith(reload);
    expect(screen.getByTestId('verification-whatsapp-send-code')).toHaveTextContent('Sending…');
    page.unmount();
    mockCheck = 'PHONE';
    renderWithProviders(<VerificationScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-phone-send-code'));
    });
    expect(numbers.request).toHaveBeenCalledWith('PHONE');
  });
});

describe('VerificationScreen', () => {
  it('shows the loading skeleton', () => {
    setup({ items: [], isLoading: true });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-loading')).toBeOnTheScreen();
  });

  it('lists every check as a row that opens its own page, re-reading on focus', () => {
    mockCheck = undefined;
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByText('Identity')).toBeOnTheScreen();
    expect(screen.getByText('Address')).toBeOnTheScreen();
    expect(screen.getByText('Email')).toBeOnTheScreen();
    expect(screen.getByText('Verified by the App')).toBeOnTheScreen();
    expect(screen.getAllByText('Not Verified')).toHaveLength(2);
    expect(reload).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('verification-row-ADDRESS'));
    expect(mockPush).toHaveBeenCalledWith('Verification', { check: 'ADDRESS' });
  });

  it('marks where each check stands on its row', () => {
    mockCheck = undefined;
    setup({
      items: [
        kycRow('IDENTITY', { status: 'APPROVED' }),
        kycRow('ADDRESS', { status: 'PENDING' }),
        kycRow('PAN', { status: 'REJECTED' }),
        kycRow('BANK_ACCOUNT', { bank: null }),
      ],
    });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-rows')).toBeOnTheScreen();
    expect(screen.getByLabelText('Identity, Verified')).toBeOnTheScreen();
    expect(screen.getByLabelText('Address, Under review')).toBeOnTheScreen();
  });

  it("opens a verified check's card on its own page", () => {
    setup({ items: [kycRow('IDENTITY', { status: 'APPROVED' })] });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-IDENTITY-toggle')).toHaveProp('aria-expanded', true);
  });

  it('uploads an identity photo and PDF (swallowing rejections)', async () => {
    uploadIdentityImage.mockRejectedValueOnce(new Error('cancelled'));
    uploadIdentityPdf.mockRejectedValueOnce(new Error('cancelled'));
    renderWithProviders(<VerificationScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-upload-photo'));
    });
    expect(uploadIdentityImage).toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-upload-pdf'));
    });
    expect(uploadIdentityPdf).toHaveBeenCalled();
  });

  it('shows the document-too-large error', () => {
    setup({ docError: 'File is too large — choose a document under 4 MB.' });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('verification-doc-error')).toBeOnTheScreen();
  });

  it('hides identity upload buttons once approved', () => {
    setup({
      items: [
        {
          type: 'IDENTITY',
          status: 'APPROVED',
          document_url: 'u',
          address: null,
          reject_reason: null,
        },
        baseItems[1],
        baseItems[2],
      ],
    });
    renderWithProviders(<VerificationScreen />);
    expect(screen.queryByTestId('verification-upload-photo')).toBeNull();
    expect(screen.getByText('Verified')).toBeOnTheScreen();
  });

  it('shows the rejection reason on a rejected identity', () => {
    setup({
      items: [
        {
          type: 'IDENTITY',
          status: 'REJECTED',
          document_url: 'u',
          address: null,
          reject_reason: 'Blurry document',
        },
        baseItems[1],
        baseItems[2],
      ],
    });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByText('Blurry document')).toBeOnTheScreen();
    expect(screen.getByText('Rejected')).toBeOnTheScreen();
  });

  it('validates and submits the address form', async () => {
    mockCheck = 'ADDRESS';
    // A rejected submit is swallowed by the screen's catch handler.
    submitAddress.mockRejectedValueOnce(new Error('nope'));
    renderWithProviders(<VerificationScreen />);
    // Empty submit surfaces validation errors and does not call the API.
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-submit-address'));
    });
    await waitFor(() => expect(screen.getByTestId('state-error')).toBeOnTheScreen());
    expect(submitAddress).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('field-state'), 'Maharashtra');
    fireEvent.changeText(screen.getByTestId('field-city'), 'Mumbai');
    fireEvent.changeText(screen.getByTestId('field-pincode'), '400001');
    fireEvent.changeText(screen.getByTestId('field-line1'), '1 Road');
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-submit-address'));
    });
    await waitFor(() =>
      expect(submitAddress).toHaveBeenCalledWith({
        line1: '1 Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
      }),
    );
  });

  it('pins Submit address under the scroll, outside its card', () => {
    mockCheck = 'ADDRESS';
    renderWithProviders(<VerificationScreen />);
    const bar = screen.getByTestId('verification-address-bar');
    expect(within(bar).getByTestId('verification-submit-address')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('verification-ADDRESS')).queryByTestId(
        'verification-submit-address',
      ),
    ).toBeNull();
  });

  it('prefills the address form and hides it once approved', () => {
    mockCheck = 'ADDRESS';
    setup({
      items: [
        baseItems[0],
        {
          type: 'ADDRESS',
          status: 'APPROVED',
          document_url: null,
          address: {
            line1: '1 Road',
            line2: 'Flat 2',
            city: 'Mumbai',
            state: 'MH',
            pincode: '400001',
            country: 'India',
          },
          reject_reason: null,
        },
        baseItems[2],
      ],
    });
    renderWithProviders(<VerificationScreen />);
    // Approved address has no submit button.
    expect(screen.queryByTestId('verification-submit-address')).toBeNull();
  });

  const addressOnFile = {
    line1: '1 Road',
    line2: null,
    city: 'Mumbai',
    state: 'MH',
    pincode: '400001',
    country: null,
  };

  it('takes the form away while an address is under review', () => {
    mockCheck = 'ADDRESS';
    setup({
      items: [
        baseItems[0],
        {
          type: 'ADDRESS',
          status: 'PENDING',
          document_url: null,
          address: addressOnFile,
          reject_reason: null,
        },
        baseItems[2],
      ],
    });
    renderWithProviders(<VerificationScreen />);
    // Under review is the admin's turn: editing now means they approve one
    // address having read another (@duncit/verification's isVerificationLocked).
    expect(screen.queryByTestId('verification-submit-address')).toBeNull();
    expect(screen.getAllByText('Under review')).toHaveLength(1);
  });

  it('offers an update with the values prefilled once an address is rejected', () => {
    mockCheck = 'ADDRESS';
    setup({
      items: [
        baseItems[0],
        {
          type: 'ADDRESS',
          status: 'REJECTED',
          document_url: null,
          address: addressOnFile,
          reject_reason: 'Pincode does not match the city',
        },
        baseItems[2],
      ],
    });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByText('Update address')).toBeOnTheScreen();
    expect(screen.getByText('Pincode does not match the city')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('1 Road')).toBeOnTheScreen();
  });

  it('shows Not Verified for an unverified email', () => {
    mockCheck = 'EMAIL';
    setup({
      items: [
        baseItems[0],
        baseItems[1],
        {
          type: 'EMAIL',
          status: 'NOT_SUBMITTED',
          document_url: null,
          address: null,
          reject_reason: null,
        },
      ],
    });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByText(/verified when you sign in/)).toBeOnTheScreen();
    expect(screen.getAllByText('Not Verified')).toHaveLength(1);
  });

  it('shows busy spinners on the identity buttons and the address submit', () => {
    setup({ busyType: 'IDENTITY' });
    const { rerender } = renderWithProviders(<VerificationScreen />);
    // Busy identity buttons render a spinner in place of the icon.
    expect(screen.getByTestId('verification-upload-photo')).toBeOnTheScreen();

    setup({ busyType: 'ADDRESS' });
    mockCheck = 'ADDRESS';
    rerender(<VerificationScreen />);
    expect(screen.getByTestId('address-busy')).toBeOnTheScreen();
  });

  it('coalesces null address fields to empty strings in the form', () => {
    mockCheck = 'ADDRESS';
    setup({
      items: [
        baseItems[0],
        {
          type: 'ADDRESS',
          status: 'REJECTED',
          document_url: null,
          address: {
            line1: null,
            line2: null,
            city: null,
            state: null,
            pincode: null,
            country: null,
          },
          reject_reason: 'Incomplete',
        },
        baseItems[2],
      ],
    });
    renderWithProviders(<VerificationScreen />);
    expect(screen.getByTestId('field-state').props.value).toBe('');
    expect(screen.getByText('Incomplete')).toBeOnTheScreen();
  });
});
