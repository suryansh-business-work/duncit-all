import { act, renderHook } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

import {
  RefreshBankVerificationDocument,
  RequestAadhaarOtpDocument,
  SubmitAadhaarVerificationDocument,
  SubmitBankVerificationDocument,
  SubmitPanVerificationDocument,
  VerifyAadhaarOtpDocument,
} from '@/graphql/verification';
import { UploadImageDocument } from '@/graphql/status';
import { WithdrawalMethod } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useKycActions } from '@/hooks/useKycActions';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockRequest = graphqlRequest as jest.Mock;
const doc = { base64: 'abc', mimeType: 'image/jpeg', fileName: 'card.jpg', size: 1024 };
const AUTH = { auth: true };

beforeEach(() => {
  mockRequest
    .mockReset()
    .mockImplementation((document: unknown) =>
      Promise.resolve(
        document === UploadImageDocument
          ? { uploadImageToImagekit: { url: 'http://img/card.jpg' } }
          : {},
      ),
    );
});

function setup() {
  const reload = jest.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useKycActions(reload));
  return { reload, ...hook };
}

describe('useKycActions', () => {
  it('uploads the Aadhaar card, sends only the digits, and re-reads the verifications', async () => {
    const { result, reload } = setup();
    await act(async () => {
      await result.current.submitDocumentNumber('AADHAAR', '4991 1866 5246', doc);
    });
    expect(mockRequest).toHaveBeenCalledWith(
      UploadImageDocument,
      expect.objectContaining({ folder: '/verifications', allowDocuments: true }),
      AUTH,
    );
    expect(mockRequest).toHaveBeenCalledWith(
      SubmitAadhaarVerificationDocument,
      { aadhaar_number: '499118665246', document_url: 'http://img/card.jpg' },
      AUTH,
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current.busyType).toBeNull();
  });

  it('sends the PAN upper-cased', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.submitDocumentNumber('PAN', 'abcde1234f', doc);
    });
    expect(mockRequest).toHaveBeenCalledWith(
      SubmitPanVerificationDocument,
      { pan_number: 'ABCDE1234F', document_url: 'http://img/card.jpg' },
      AUTH,
    );
  });

  it('refuses a card over 4 MB before uploading it', async () => {
    const { result } = setup();
    await expect(
      result.current.submitDocumentNumber('PAN', 'ABCDE1234F', { ...doc, size: 5 * 1024 * 1024 }),
    ).rejects.toThrow('Please upload a document under 4 MB.');
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('passes a failed upload on and does not re-read, clearing busy', async () => {
    mockRequest.mockRejectedValueOnce(new Error('ImageKit is unreachable'));
    const { result, reload } = setup();
    await act(async () => {
      await expect(
        result.current.submitDocumentNumber('AADHAAR', '499118665246', doc),
      ).rejects.toThrow('ImageKit is unreachable');
    });
    expect(reload).not.toHaveBeenCalled();
    expect(result.current.busyType).toBeNull();
  });

  it('starts the bank check with the generated method enum', async () => {
    const { result, reload } = setup();
    await act(async () => {
      await result.current.submitBank({
        payout_method: 'IMPS',
        account_holder_name: 'Asha Rao',
        account_number: '123456789012',
        ifsc_code: 'HDFC0001234',
      });
    });
    expect(mockRequest).toHaveBeenCalledWith(
      SubmitBankVerificationDocument,
      {
        input: {
          payout_method: WithdrawalMethod.Imps,
          account_holder_name: 'Asha Rao',
          account_number: '123456789012',
          ifsc_code: 'HDFC0001234',
        },
      },
      AUTH,
    );
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('maps UPI and NEFT too', async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.submitBank({
        payout_method: 'UPI',
        account_holder_name: 'A',
        upi_id: 'asha@okhdfc',
      });
      await result.current.submitBank({
        payout_method: 'NEFT',
        account_holder_name: 'A',
        account_number: '123456',
        ifsc_code: 'HDFC0001234',
      });
    });
    const methods = mockRequest.mock.calls.map(
      ([, vars]) => (vars as { input: { payout_method: string } }).input.payout_method,
    );
    expect(methods).toEqual([WithdrawalMethod.Upi, WithdrawalMethod.Neft]);
  });

  it('asks Razorpay for a pending answer and re-reads', async () => {
    const { result, reload } = setup();
    await act(async () => {
      await result.current.refreshBank();
    });
    expect(mockRequest).toHaveBeenCalledWith(RefreshBankVerificationDocument, undefined, AUTH);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('marks the bank card busy while the check runs', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockRequest.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const { result } = setup();
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.refreshBank();
    });
    expect(result.current.busyType).toBe('BANK_ACCOUNT');
    await act(async () => {
      finish({});
      await pending;
    });
    expect(result.current.busyType).toBeNull();
  });

  it('picks a photo with the permission message, and a PDF', async () => {
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({
      granted: false,
    });
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: true,
      assets: null,
    });
    const { result } = setup();
    await expect(result.current.pickImage()).rejects.toThrow(
      'Photo access is needed to upload a document.',
    );
    await expect(result.current.pickPdf()).resolves.toBeNull();
  });

  it('sends a vendor-checked PAN without a card and uploads nothing', async () => {
    const { result, reload } = setup();
    await act(async () => {
      await result.current.submitDocumentNumber('PAN', 'abcde1234f', null);
    });
    expect(mockRequest).not.toHaveBeenCalledWith(UploadImageDocument, expect.anything(), AUTH);
    expect(mockRequest).toHaveBeenCalledWith(
      SubmitPanVerificationDocument,
      { pan_number: 'ABCDE1234F', document_url: null },
      AUTH,
    );
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('never sends an Aadhaar without its card', async () => {
    const { result, reload } = setup();
    await expect(
      result.current.submitDocumentNumber('AADHAAR', '4991 1866 5246', null),
    ).rejects.toThrow('Choose a photo or PDF of the card first.');
    expect(mockRequest).not.toHaveBeenCalledWith(
      SubmitAadhaarVerificationDocument,
      expect.anything(),
      AUTH,
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it('asks for the Aadhaar OTP with only the digits and re-reads nothing yet', async () => {
    const { result, reload } = setup();
    await act(async () => {
      await result.current.requestAadhaarOtp('4991 1866 5246');
    });
    expect(mockRequest).toHaveBeenCalledWith(
      RequestAadhaarOtpDocument,
      { aadhaar_number: '499118665246' },
      AUTH,
    );
    expect(reload).not.toHaveBeenCalled();
    expect(result.current.busyType).toBeNull();
  });

  it('lets a refused OTP request through and is no longer busy', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Daily limit reached'));
    const { result } = setup();
    await act(async () => {
      await expect(result.current.requestAadhaarOtp('4991 1866 5246')).rejects.toThrow(
        'Daily limit reached',
      );
    });
    expect(result.current.busyType).toBeNull();
  });

  it('checks the OTP trimmed, then re-reads the verifications', async () => {
    const { result, reload } = setup();
    await act(async () => {
      await result.current.verifyAadhaarOtp(' 123456 ');
    });
    expect(mockRequest).toHaveBeenCalledWith(VerifyAadhaarOtpDocument, { otp: '123456' }, AUTH);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
