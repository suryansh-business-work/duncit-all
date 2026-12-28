import { useCallback, useRef, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { BrandWizardDocument } from '@/graphql/brand-wizard';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

export type WizardBrand = NonNullable<ResultOf<typeof BrandWizardDocument>['myEcommBrand']>;

export interface BrandWizardRecord {
  /** Null while the brand is new: its first save makes one. */
  brand: WizardBrand | null;
  accountEmail: string;
}

/**
 * What the brand wizard opens on: the partner's brand and their account's
 * email. `id` null starts a new brand; once it is saved (`onSaved`) a reload
 * asks for that brand.
 */
export function useBrandWizard(id: string | null) {
  const { t } = useTranslation();
  const savedId = useRef(id);
  const email = useRef('');
  const [record, setRecord] = useState<BrandWizardRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await graphqlRequest(
      BrandWizardDocument,
      { id: savedId.current ?? '', saved: savedId.current !== null },
      { auth: true },
    );
    email.current = data.me?.email ?? '';
    setRecord({ brand: data.myEcommBrand ?? null, accountEmail: email.current });
    setError(null);
  }, []);
  const { refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, t('mweb.brandOrders.loadFailed'))),
  });

  return {
    record,
    error,
    reload: () => fireAndForget(refetch()),
    /** A save answered with the brand as it now stands. */
    onSaved: (brand: WizardBrand) => {
      savedId.current = brand.id;
      setRecord({ brand, accountEmail: email.current });
    },
  };
}
