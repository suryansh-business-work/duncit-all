/**
 * `@duncit/strategic-network` — Strategic Onboarding for the portals.
 *
 * Nearby mapping (CRM, onboarded partners and Google Maps, no AI): Onboarding
 * mounts `NearbyMapping`, a CRM lead mounts `LeadNearby`.
 *
 * The researched network (External Lead Discovery): Onboarding mounts `StrategicNetwork`, a CRM lead mounts
 * `LeadStrategicNetwork` and User Management `UserStrategicNetwork`; all three
 * are the same map, table, drawers and data.
 */
export { default as StrategicNetwork } from './panels/StrategicNetwork';
export { default as LeadStrategicNetwork } from './panels/LeadStrategicNetwork';
export { default as UserStrategicNetwork } from './panels/UserStrategicNetwork';
export { default as NearbyMapping } from './nearby/NearbyMapping';
export { default as LeadNearby } from './nearby/LeadNearby';
export { default as ReadinessChip } from './readiness/ReadinessChip';
export { default as ReadinessScale } from './readiness/ReadinessScale';
export type { NearbyOptions } from './nearby/NearbyWorkspace';
export { default as RadiusField } from './forms/RadiusField';
export { ShortlistForm, type ShortlistFormValues } from './forms/shortlist';
export { default as ShortlistCard } from './shortlists/ShortlistCard';
export { useRemoveShortlist } from './shortlists/useRemoveShortlist';
export type { NetworkOptions } from './panels/NetworkWorkspace';
export type { ContactActions } from './drawers/ContactDrawer';
export { CrmStatusChip, OnboardingStatusChip, ResearchStatusChip, ScoreChip, TypeChip } from './StrategicChips';
export { answerOf, attempt } from './attempt';
export { useTranslation as useStrategicTranslation, fallbackT as strategicFallbackT, type Translate as StrategicT } from './i18n';
export { STRATEGIC_ENTITY_FRAGMENT, STRATEGIC_JOB_FRAGMENT } from './queries';
export type { ContactDetails, NearbyContact, Entity as StrategicEntityRow, Job as StrategicJobRow } from './types';
