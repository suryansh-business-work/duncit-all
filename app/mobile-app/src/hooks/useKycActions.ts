import { useCallback, useState } from 'react';
import {
  DOCUMENT_NUMBER_CONFIG,
  isDocumentTooLarge,
  type BankInput,
  type BankMethod,
} from '@duncit/verification';

import {
  RefreshBankVerificationDocument,
  RequestAadhaarOtpDocument,
  SubmitAadhaarVerificationDocument,
  SubmitBankVerificationDocument,
  SubmitPanVerificationDocument,
  VerifyAadhaarOtpDocument,
} from '@/graphql/verification';
import { WithdrawalMethod } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';

import {
  pickVerificationImage,
  pickVerificationPdf,
  uploadVerificationDoc,
  type PickedDoc,
} from './verificationDocs';

export type KycType = 'AADHAAR' | 'PAN' | 'BANK_ACCOUNT';

/** The shared method names onto the generated enum the mutation is typed with. */
const METHOD: Readonly<Record<BankMethod, WithdrawalMethod>> = {
  UPI: WithdrawalMethod.Upi,
  IMPS: WithdrawalMethod.Imps,
  NEFT: WithdrawalMethod.Neft,
};

/**
 * Aadhaar, PAN and the ₹1 bank check — the same mutations mWeb's cards send.
 * Every action re-reads the verifications when it lands and throws when it
 * fails, so the card that started it can say what went wrong.
 */
export function useKycActions(reload: () => Promise<void>) {
  const { t } = useTranslation();
  const [busyType, setBusyType] = useState<KycType | null>(null);

  const run = useCallback(
    async (type: KycType, work: () => Promise<unknown>) => {
      setBusyType(type);
      try {
        await work();
        await reload();
      } finally {
        setBusyType(null);
      }
    },
    [reload],
  );

  const pickImage = useCallback(
    () => pickVerificationImage(t('verification.photoPermission')),
    [t],
  );

  /**
   * Upload the card (when one was chosen — a vendor-checked PAN needs none), then
   * send the number as the shared config cleans it. Aadhaar always has a card here:
   * its card-free path is the OTP.
   */
  const submitDocumentNumber = useCallback(
    async (kind: 'AADHAAR' | 'PAN', value: string, doc: PickedDoc | null) => {
      if (doc && isDocumentTooLarge(doc)) throw new Error(t('verification.tooLarge'));
      const number = DOCUMENT_NUMBER_CONFIG[kind].toInput(value);
      await run(kind, async () => {
        const url = doc ? await uploadVerificationDoc(doc) : null;
        if (kind === 'AADHAAR') {
          if (!url) throw new Error(t('verification.cardRequired'));
          await graphqlRequest(
            SubmitAadhaarVerificationDocument,
            { aadhaar_number: number, document_url: url },
            { auth: true },
          );
        } else {
          await graphqlRequest(
            SubmitPanVerificationDocument,
            { pan_number: number, document_url: url },
            { auth: true },
          );
        }
      });
    },
    [run, t],
  );

  /** Ask for the Aadhaar OTP. Nothing to re-read yet: the row changes only once the OTP is checked. */
  const requestAadhaarOtp = useCallback(async (value: string) => {
    setBusyType('AADHAAR');
    try {
      const data = await graphqlRequest(
        RequestAadhaarOtpDocument,
        { aadhaar_number: DOCUMENT_NUMBER_CONFIG.AADHAAR.toInput(value) },
        { auth: true },
      );
      return data.requestAadhaarOtp;
    } finally {
      setBusyType(null);
    }
  }, []);

  const verifyAadhaarOtp = useCallback(
    (otp: string) =>
      run('AADHAAR', () =>
        graphqlRequest(VerifyAadhaarOtpDocument, { otp: otp.trim() }, { auth: true }),
      ),
    [run],
  );

  const submitBank = useCallback(
    (input: BankInput) =>
      run('BANK_ACCOUNT', () =>
        graphqlRequest(
          SubmitBankVerificationDocument,
          { input: { ...input, payout_method: METHOD[input.payout_method] } },
          { auth: true },
        ),
      ),
    [run],
  );

  const refreshBank = useCallback(
    () =>
      run('BANK_ACCOUNT', () =>
        graphqlRequest(RefreshBankVerificationDocument, undefined, { auth: true }),
      ),
    [run],
  );

  return {
    busyType,
    pickImage,
    pickPdf: pickVerificationPdf,
    submitDocumentNumber,
    requestAadhaarOtp,
    verifyAadhaarOtp,
    submitBank,
    refreshBank,
  };
}
