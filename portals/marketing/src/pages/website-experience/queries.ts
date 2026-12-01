import { gql } from '@apollo/client';
import type {
  WebsiteExperienceCalendarEntry,
  WebsiteExperienceComponent,
  WebsiteExperienceConflict,
  WebsiteExperienceHealth,
  WebsiteExperiencePermission,
  WebsiteExperiencePreview,
  WebsiteExperienceSettings,
  WebsiteExperienceSite,
  WebsiteExperienceValidation,
  WebsiteExperienceVersion,
} from '@duncit/gql-types';

/** Every value a component can hold; only the ones its type takes come back filled in. */
export const COMPONENT_VALUES = gql`
  fragment WebsiteComponentValueFields on WebsiteComponentValues {
    eyebrow
    heading
    body
    badge
    cta_label
    cta_url
    secondary_cta_label
    secondary_cta_url
    image_desktop
    image_mobile
    image_alt
    image_position
    video_url
    video_poster
    video_loop
    video_transcript
    theme
    background_color
    text_color
    button_color
    align
    size
    position
    sticky
    show_countdown
    countdown_to
    countdown_end
    countdown_end_text
    show_form
    lead_type
    form_fields
    form_submit_label
    form_consent
    form_success_heading
    form_success_body
    page_slug
    page_seo_title
    page_seo_description
    sections {
      heading
      body
      image_url
    }
    shapes
    colors
    motion
    intensity
    garland_style
    overlay_style
    overlay_color
    side
    corners
    light_primary
    dark_primary
    light_background
    dark_background
    logo_light
    logo_dark
  }
`;

export const CONFLICT_FIELDS = gql`
  fragment WebsiteConflictFields on WebsiteExperienceConflict {
    severity
    site
    placement
    component_id
    other_kind
    other_id
    other_name
    other_component_id
    other_component_type
    winner
    reason
    suggestion
  }
`;

export const LOG_FIELDS = gql`
  fragment WebsiteLogFields on WebsiteExperienceLog {
    id
    kind
    entity_id
    entity_name
    action
    actor_id
    actor_name
    source
    sites
    status
    version
    before_json
    after_json
    created_at
  }
`;

export const VERSION_FIELDS = gql`
  fragment WebsiteVersionFields on WebsiteExperienceVersion {
    version
    name
    note
    published
    saved_by
    saved_at
  }
`;

const SETTINGS_FIELDS = gql`
  fragment WebsiteSettingsFields on WebsiteExperienceSettings {
    campaigns {
      enabled
      reason
      changed_by
      changed_at
    }
    occasions {
      enabled
      reason
      changed_by
      changed_at
    }
    cooldown_seconds
    max_intrusive
    updated_at
  }
`;

/* What both systems answer alike: their own queries name these fields with an alias. */

export interface CalendarData {
  entries: WebsiteExperienceCalendarEntry[];
}

export interface ValidationData {
  validation: WebsiteExperienceValidation;
}

export interface VersionsData {
  versions: WebsiteExperienceVersion[];
}

export interface SitesData {
  websiteExperienceSites: WebsiteExperienceSite[];
}

export const EXPERIENCE_SITES = gql`
  query WebsiteExperienceSites {
    websiteExperienceSites {
      site
      name
      url
      pages {
        path
        label
        dynamic
      }
      placements {
        placement
        pages
        components
      }
    }
  }
`;

export interface RegistryData {
  websiteExperienceComponents: WebsiteExperienceComponent[];
}

export const EXPERIENCE_COMPONENTS = gql`
  query WebsiteExperienceComponents($kind: WebsiteExperienceKind!) {
    websiteExperienceComponents(kind: $kind) {
      type
      kind
      category
      layer
      placements
      group
      intrusive
      dismissible
      triggers
      devices
      help
      fields {
        key
        type
        group
        required
        max_length
        min
        max
        options
        depends_on_field
        depends_on_values
        default_json
        help
      }
    }
  }
`;

export interface PermissionsData {
  websiteExperiencePermissions: WebsiteExperiencePermission[];
}

export const EXPERIENCE_PERMISSIONS = gql`
  query WebsiteExperiencePermissions {
    websiteExperiencePermissions
  }
`;

export interface SettingsData {
  websiteExperienceSettings: WebsiteExperienceSettings;
}

export const EXPERIENCE_SETTINGS = gql`
  query WebsiteExperienceSettings {
    websiteExperienceSettings {
      ...WebsiteSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const SET_EXPERIENCE_SWITCH = gql`
  mutation SetWebsiteExperienceSwitch($kind: WebsiteExperienceKind!, $enabled: Boolean!, $reason: String!) {
    setWebsiteExperienceSwitch(kind: $kind, enabled: $enabled, reason: $reason) {
      ...WebsiteSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_EXPERIENCE_SAFEGUARDS = gql`
  mutation UpdateWebsiteExperienceSafeguards($input: WebsiteExperienceSafeguardsInput!) {
    updateWebsiteExperienceSafeguards(input: $input) {
      ...WebsiteSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export interface HealthData {
  websiteExperienceHealth: WebsiteExperienceHealth[];
}

export const EXPERIENCE_HEALTH = gql`
  query WebsiteExperienceHealth {
    websiteExperienceHealth {
      site
      loads_today
      render_errors_today
      last_error
      last_error_at
      slots {
        placement
        last_seen_at
      }
    }
  }
`;

export interface ConflictsData {
  websiteExperienceConflicts: WebsiteExperienceConflict[];
}

export const EXPERIENCE_CONFLICTS = gql`
  query WebsiteExperienceConflicts($site: WebsiteNavSite, $include_drafts: Boolean) {
    websiteExperienceConflicts(site: $site, include_drafts: $include_drafts) {
      ...WebsiteConflictFields
    }
  }
  ${CONFLICT_FIELDS}
`;

export interface ActiveData {
  websiteExperienceActive: string;
}

export const EXPERIENCE_ACTIVE = gql`
  query WebsiteExperienceActive($site: WebsiteNavSite!, $path: String) {
    websiteExperienceActive(site: $site, path: $path)
  }
`;

export interface PreviewData {
  websiteExperiencePreview: WebsiteExperiencePreview;
}

export const EXPERIENCE_PREVIEW = gql`
  query WebsiteExperiencePreview($input: WebsiteExperiencePreviewInput!) {
    websiteExperiencePreview(input: $input) {
      url
      token
      site
      path
      origin
      expires_at
      config_json
    }
  }
`;

export interface DraftData {
  websiteExperienceDraft: string;
}

export const EXPERIENCE_DRAFT = gql`
  query WebsiteExperienceDraft($input: WebsiteExperienceDraftInput!) {
    websiteExperienceDraft(input: $input)
  }
`;

/** A saved record a preview can be combined with, by name. */
export interface NamedRecord {
  id: string;
  name: string;
}

export interface CombineData {
  websiteCampaignsTable: { rows: NamedRecord[] };
  websiteOccasionsTable: { rows: NamedRecord[] };
}

export const COMBINE_OPTIONS = gql`
  query WebsiteExperienceCombine($query: TableQueryInput) {
    websiteCampaignsTable(query: $query) {
      rows {
        id
        name
      }
    }
    websiteOccasionsTable(query: $query) {
      rows {
        id
        name
      }
    }
  }
`;
