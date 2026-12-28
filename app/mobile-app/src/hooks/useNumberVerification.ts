import { useCallback, useState } from 'react';
import type { ContactField } from '@duncit/verification';

import {
  ConfirmMyNumberVerificationOtpDocument,
  RequestMyNumberVerificationOtpDocument,
} from '@/graphql/verification';
import { ContactPhoneField } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

/** The shared field names onto the generated enum the mutations are typed with. */
const FIELD: Readonly<Record<ContactField, ContactPhoneField>> = {
  PHONE: ContactPhoneField.Phone,
  WHATSAPP: ContactPhoneField.Whatsapp,
};

/**
 * PHONE and WHATSAPP: a code to the number already on the account — the same two
 * mutations mWeb's ContactNumberCard sends. `request` answers with what the server said:
 * how long the code works, when another may be sent, and the test code
 * (only while no SMS or WhatsApp provider is set up); `confirm` re-reads the
 * verifications once the number is proved. Both throw on failure, so the card
 * that started them can say what went wrong.
 */
export function useNumberVerification(reload: () => Promise<void>) {
  const [busyField, setBusyField] = useState<ContactField | null>(null);

  const request = useCallback(async (field: ContactField) => {
    setBusyField(field);
    try {
      const data = await graphqlRequest(
        RequestMyNumberVerificationOtpDocument,
        { field: FIELD[field] },
        { auth: true },
      );
      return data.requestMyNumberVerificationOtp;
    } finally {
      setBusyField(null);
    }
  }, []);

  const confirm = useCallback(
    async (field: ContactField, otp: string) => {
      setBusyField(field);
      try {
        await graphqlRequest(
          ConfirmMyNumberVerificationOtpDocument,
          { field: FIELD[field], otp: otp.trim() },
          { auth: true },
        );
        await reload();
      } finally {
        setBusyField(null);
      }
    },
    [reload],
  );

  return { busyField, request, confirm };
}
