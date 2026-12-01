import type {
  WebsiteCampaignComponent,
  WebsiteCampaignComponentType,
  WebsiteComponentValues,
  WebsiteComponentValuesInput,
  WebsiteExperienceComponent,
  WebsiteExperienceDevice,
  WebsiteExperienceField,
  WebsiteExperienceFrequency,
  WebsiteExperienceKind,
  WebsiteExperiencePlacement,
  WebsiteExperienceSite,
  WebsiteExperienceStatus,
  WebsiteExperienceTrigger,
  WebsiteNavSite,
  WebsiteOccasionComponent,
  WebsiteOccasionComponentType,
} from '@duncit/gql-types';

/** The words both consoles use, on the API's own types. */
export type Kind = WebsiteExperienceKind;
export type Site = WebsiteNavSite;
export type Placement = WebsiteExperiencePlacement;
export type Device = WebsiteExperienceDevice;
export type Trigger = WebsiteExperienceTrigger;
export type Frequency = WebsiteExperienceFrequency;
export type Status = WebsiteExperienceStatus;
export type ComponentType = WebsiteCampaignComponentType | WebsiteOccasionComponentType;
export type ComponentDef = WebsiteExperienceComponent;
export type FieldDef = WebsiteExperienceField;
export type SiteDef = WebsiteExperienceSite;
export type ApiValues = WebsiteComponentValues;
export type ApiValuesInput = WebsiteComponentValuesInput;
export type ApiComponent = WebsiteCampaignComponent | WebsiteOccasionComponent;

/** The key of a value a component can hold. */
export type FieldKey = Exclude<keyof WebsiteComponentValues, '__typename'>;

export const SITES = ['MAIN', 'EARNWITH', 'ADS', 'PARTNERS'] as const satisfies readonly Site[];
export const DEVICES = ['DESKTOP', 'TABLET', 'MOBILE'] as const satisfies readonly Device[];
export const STATUSES = ['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED'] as const satisfies readonly Status[];

/** One block of a landing page. */
export interface Section {
  heading: string;
  body: string;
  image_url: string;
}

/** What a field of a component holds while it is being written: text is never null, so inputs stay controlled. */
export type FieldValue = string | number | boolean | null | string[] | Section[];
export type FieldValues = Record<string, FieldValue>;

/** What differs on one website. */
export interface OverrideValues {
  site: Site;
  values: FieldValues;
}

/** One component as the editor holds it. Whole numbers are kept as they are typed. */
export interface ComponentValues {
  id: string;
  type: ComponentType;
  enabled: boolean;
  placement: Placement;
  values: FieldValues;
  site_overrides: OverrideValues[];
  pages: string[];
  exclude_pages: string[];
  devices: Device[];
  trigger: Trigger;
  delay_seconds: string;
  scroll_percent: string;
  frequency: Frequency;
  frequency_hours: string;
  max_views: string;
  dismissible: boolean;
  dismiss_hours: string;
  suppress_after_conversion: boolean;
}

/** What the two editors' forms share: the pieces in this folder read and write these and nothing else. */
export interface ExperienceFormValues {
  name: string;
  description: string;
  sites: Site[];
  components: ComponentValues[];
  starts_at: string;
  ends_at: string;
  timezone: string;
  priority: string;
}

/** The registry of one system, by type. */
export type Registry = ReadonlyMap<string, ComponentDef>;
