import type {
  CrmAppNearbyAreaUsersQuery,
  CrmAppNearbyCentreFieldsFragment,
  CrmAppNearbyCentresQuery,
  CrmAppNearbyContactQuery,
  CrmAppNearbyMapFieldsFragment,
  CrmAppNearbyMatchFieldsFragment,
  CrmAppNearbyShortlistsQuery,
  CrmAppReadNearbyPdfMutation,
} from '@/generated/graphql/graphql';

/** Who Duncit already has around a lead, as the app's operations return it. */
export type NearbyMap = CrmAppNearbyMapFieldsFragment;
export type NearbyArea = NonNullable<NearbyMap['area']>;
export type NearbyAreaUser =
  CrmAppNearbyAreaUsersQuery['strategicNearbyAreaUsersTable']['rows'][number];
export type NearbyCentre = CrmAppNearbyCentreFieldsFragment;
export type NearbyCentres = CrmAppNearbyCentresQuery['strategicNearbyCentres'];
export type NearbyMatch = CrmAppNearbyMatchFieldsFragment;
export type NearbyContact = CrmAppNearbyContactQuery['strategicNearbyContact'];
export type NearbyShortlist = CrmAppNearbyShortlistsQuery['strategicNearbyShortlists'][number];
export type NearbyPdf = CrmAppReadNearbyPdfMutation['readStrategicNearbyPdf'];
