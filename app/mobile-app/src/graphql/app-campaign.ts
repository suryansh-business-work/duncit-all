import { gql } from '@/generated/graphql';

/** Tells an app campaign what the signed-in member did with it: they saw it, or followed its link. */
export const RecordAppCampaignEventDocument = gql(`
  mutation MobileRecordAppCampaignEvent($input: AppCampaignEventInput!) {
    recordAppCampaignEvent(input: $input)
  }
`);
