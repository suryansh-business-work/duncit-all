import type { ResultOf } from '@graphql-typed-document-node/core';

import type {
  CrmAppMyConnectedAccountsDocument,
  CrmAppMyLoginActivityDocument,
  CrmAppMyProfileDetailsDocument,
} from '@/graphql/profile';

/** The profile's tabs, in the portal's order. */
export const PROFILE_TABS = [
  'profile',
  'security',
  'activity',
  'notifications',
  'ai-usage',
] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** The portal profile's avatar size. */
export const PROFILE_PHOTO_SIZE = 72;

export type MyProfile = NonNullable<ResultOf<typeof CrmAppMyProfileDetailsDocument>['me']>;

export type ConnectedAccounts = ResultOf<
  typeof CrmAppMyConnectedAccountsDocument
>['myConnectedAccounts'];

export type LoginActivity = ResultOf<typeof CrmAppMyLoginActivityDocument>['myLoginActivity'];
export type LoginActivityEntry = LoginActivity['entries'][number];
