import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import type { VerificationOptions } from '@duncit/verification';

import { VerificationOptionsDocument } from '@/graphql/verification';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * Which checks the active KYC vendor answers at once — the Aadhaar OTP and the
 * card-free PAN check. Null until it lands, and null if it fails: the cards then
 * stay on manual review, which always works. Same query mWeb's page sends.
 */
export function useVerificationOptions(): VerificationOptions | null {
  const [options, setOptions] = useState<VerificationOptions | null>(null);

  useEffect(() => {
    let active = true;
    graphqlRequest(VerificationOptionsDocument, undefined, { auth: true })
      .then((data) => {
        if (active) setOptions(data.myVerificationOptions);
      })
      .catch((error: unknown) => logs.mobileApp.warn('verification', 'options', { error }));
    return () => {
      active = false;
    };
  }, []);

  return options;
}
