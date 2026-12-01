import { gql } from '@/generated/graphql';

/**
 * CRM › CRM Mobile App › Settings — the portal's switch for whether a sign-in
 * to this app goes through Security Verification, read and saved with the same
 * operations.
 */
export const CrmAppSecuritySettingsDocument = gql(`
  query CrmAppSecuritySettings {
    crmAppSettings { security_verification }
  }
`);

export const CrmAppUpdateSecuritySettingsDocument = gql(`
  mutation CrmAppUpdateSecuritySettings($input: UpdateCrmAppSettingsInput!) {
    updateCrmAppSettings(input: $input) { security_verification }
  }
`);

/** The other half of that page: which Slack channel each environment's build is published to. */
export const CrmAppBuildChannelsDocument = gql(`
  query CrmAppBuildChannels {
    crmAppBuildSettings {
      slack_configured
      production_channel
      staging_channel
      channels { id name is_private is_member }
      channels_error
    }
  }
`);

export const CrmAppUpdateBuildChannelsDocument = gql(`
  mutation CrmAppUpdateBuildChannels($input: UpdateCrmAppBuildSettingsInput!) {
    updateCrmAppBuildSettings(input: $input) {
      slack_configured
      production_channel
      staging_channel
      channels { id name is_private is_member }
      channels_error
    }
  }
`);

/** The newest build of this app per platform and environment, as the portal's Download page lists them. */
export const CrmAppLatestBuildsDocument = gql(`
  query CrmAppLatestBuilds {
    crmAppDownload {
      production { version build_number created_at artifacts { kind url size_mb } }
      staging { version build_number created_at artifacts { kind url size_mb } }
      ios_production { version build_number created_at artifacts { kind url size_mb } }
      ios_staging { version build_number created_at artifacts { kind url size_mb } }
    }
  }
`);
