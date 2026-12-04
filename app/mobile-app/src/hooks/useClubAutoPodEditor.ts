import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { filterProductsForClub, podContentRejectionMessage } from '@duncit/utils';

import {
  buildAutoPodInput,
  type AutoPodFormValues,
} from '@/components/club-admin/auto-pod/autoPod.form';
import { ClubAdminClubDocument, ClubAdminCreateAutoPodDocument } from '@/graphql/club-admin';
import { CreatePodOptionsDocument } from '@/graphql/create-pod';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

type EditorClub = NonNullable<ResultOf<typeof ClubAdminClubDocument>['club']>;
type Products = ResultOf<typeof CreatePodOptionsDocument>['availablePodProducts'];

interface Loaded {
  club: EditorClub | null;
  products: NonNullable<Products>;
}

async function loadEditor(clubId: string): Promise<Loaded> {
  const [options, clubRes] = await Promise.all([
    graphqlRequest(CreatePodOptionsDocument, undefined, { auth: true }),
    graphqlRequest(ClubAdminClubDocument, { club_doc_id: clubId }, { auth: true }),
  ]);
  return { club: clubRes.club ?? null, products: options.availablePodProducts ?? [] };
}

/**
 * The Club Admin's "New Auto Pod" — the twin of mWeb's `ClubAutoPodEditorPage`
 * (rule 27): the club resolved first, because its category is what the Auto Pod
 * is locked to, the products narrowed to that category, and one `submit` that
 * writes through `createAutoPod` pinned to the club. Create-only, as on mWeb:
 * editing and cancelling an Auto Pod stay with Duncit admins.
 */
export function useClubAutoPodEditor(clubId: string, genericError: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setHasError(false);
    loadEditor(clubId)
      .then((result) => active && setLoaded(result))
      .catch(() => active && setHasError(true))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [clubId, attempt]);

  const club = loaded?.club ?? null;
  // Only products in the club's own category, as the pod editor offers them.
  const products: Loaded['products'] = club
    ? filterProductsForClub(loaded?.products ?? [], club)
    : [];

  /** Resolves true once the server has the Auto Pod; false with `saveError` set. */
  const submit = async (values: AutoPodFormValues): Promise<boolean> => {
    if (!club?.category_id) return false;
    setBusy(true);
    setSaveError(null);
    try {
      await graphqlRequest(
        ClubAdminCreateAutoPodDocument,
        { input: buildAutoPodInput(values, club.category_id), club_id: club.id },
        { auth: true },
      );
      return true;
    } catch (error) {
      // A content refusal names the rules it broke, exactly as on mWeb.
      setSaveError(podContentRejectionMessage(error) ?? toErrorMessage(error, genericError));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    isLoading,
    hasError,
    notFound: !isLoading && !hasError && !club,
    club,
    products,
    busy,
    saveError,
    submit,
    refetch: () => setAttempt((value) => value + 1),
  };
}
