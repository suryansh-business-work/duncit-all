import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { isDocumentTooLarge } from '@duncit/verification';

import {
  MyVerificationsDocument,
  SubmitAddressVerificationDocument,
  SubmitVerificationDocument,
} from '@/graphql/verification';
import { VerificationType } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import { useRefreshRegistration } from '@/components/PullToRefresh';

import {
  pickVerificationImage,
  pickVerificationPdf,
  uploadVerificationDoc,
  type PickedDoc,
} from './verificationDocs';

export type Verification = ResultOf<typeof MyVerificationsDocument>['myVerifications'][number];

/** Structured address payload for the ADDRESS verification form. */
export interface AddressInput {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
}

/**
 * Documents over 4 MB are rejected client-side before upload (server stores the
 * URL only). Re-exported so this screen and its tests read the one cap
 * @duncit/verification owns, which mWeb's card enforces too.
 */
export { MAX_DOC_BYTES } from '@duncit/verification';

/**
 * Every type this version draws. The server answers in its own order whatever
 * order is asked, and without the list it answers only the three types older
 * app versions know.
 */
const ALL_TYPES = Object.values(VerificationType);

/** Loads the user's verifications (Identity, Address, Email, Aadhaar, PAN, bank
 * account) and submits an IDENTITY document (image or PDF, 4 MB cap) or a
 * structured ADDRESS form. The KYC actions live in useKycActions. */
export function useVerifications() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Verification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  const [busyType, setBusyType] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await graphqlRequest(
      MyVerificationsDocument,
      { types: ALL_TYPES },
      { auth: true },
    );
    setItems(data.myVerifications);
  }, []);

  useEffect(() => {
    let active = true;
    load()
      .catch((err) => active && setError(err))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [load]);

  useRefreshRegistration(load);

  const submitIdentity = useCallback(
    async (doc: PickedDoc) => {
      if (isDocumentTooLarge(doc)) {
        setDocError(t('verification.tooLarge'));
        return;
      }
      setDocError(null);
      setBusyType('IDENTITY');
      try {
        const url = await uploadVerificationDoc(doc);
        await graphqlRequest(
          SubmitVerificationDocument,
          { type: VerificationType.Identity, document_url: url },
          { auth: true },
        );
        await load();
      } finally {
        setBusyType(null);
      }
    },
    [load, t],
  );

  const uploadIdentityImage = useCallback(async () => {
    const doc = await pickVerificationImage(t('verification.photoPermission'));
    if (doc) await submitIdentity(doc);
  }, [submitIdentity, t]);

  const uploadIdentityPdf = useCallback(async () => {
    const doc = await pickVerificationPdf();
    if (doc) await submitIdentity(doc);
  }, [submitIdentity]);

  const submitAddress = useCallback(
    async (values: AddressInput) => {
      setBusyType('ADDRESS');
      try {
        await graphqlRequest(SubmitAddressVerificationDocument, values, { auth: true });
        await load();
      } finally {
        setBusyType(null);
      }
    },
    [load],
  );

  return {
    items,
    isLoading,
    error,
    busyType,
    docError,
    reload: load,
    uploadIdentityImage,
    uploadIdentityPdf,
    submitAddress,
  };
}
