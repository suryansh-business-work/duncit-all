import { buildProfileDetailsInput, type ProfileDetailsValues } from '@duncit/forms/schemas';

import {
  CrmAppMyProfileDetailsDocument,
  CrmAppSetProfileVisibilityDocument,
  CrmAppUpdateMyProfileDocument,
} from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import type { Translate } from '@/i18n/fallback';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';

const NO_VARS = {};

/** The signed-in person's profile: read, saved and made public or private with the portal's operations. */
export function useMyProfile(t: Translate) {
  const query = useGqlQuery(CrmAppMyProfileDetailsDocument, NO_VARS, {
    fallbackError: t('shell.profile.details.loadFailed'),
  });

  const save = async (values: ProfileDetailsValues) => {
    const { updateMyProfile } = await gqlRequest(CrmAppUpdateMyProfileDocument, {
      input: buildProfileDetailsInput(values),
    });
    // Home's greeting and the More card read the name from the session.
    const { first_name, last_name } = updateMyProfile;
    useAuthStore.setState(({ user }) => ({ user: user && { ...user, first_name, last_name } }));
    await query.refetch();
  };

  const setPrivate = async (isPrivate: boolean) => {
    await gqlRequest(CrmAppSetProfileVisibilityDocument, {
      visibility: isPrivate ? 'PRIVATE' : 'PUBLIC',
    });
    await query.refetch();
  };

  return {
    profile: query.data?.me ?? null,
    loading: query.loading,
    error: query.error,
    refetch: query.refetch,
    save,
    setPrivate,
  };
}

export type MyProfileState = ReturnType<typeof useMyProfile>;
