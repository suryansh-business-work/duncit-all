/**
 * `@duncit/strategic-network` — Strategic Onboarding's network of partners for
 * the portals. Onboarding mounts `StrategicNetwork`, a CRM lead mounts
 * `LeadStrategicNetwork` and User Management `UserStrategicNetwork`; all three
 * are the same map, table, drawers and data.
 */
export { default as StrategicNetwork } from './panels/StrategicNetwork';
export { default as LeadStrategicNetwork } from './panels/LeadStrategicNetwork';
export { default as UserStrategicNetwork } from './panels/UserStrategicNetwork';
export type { NetworkOptions } from './panels/NetworkWorkspace';
export type { ContactActions } from './drawers/ContactDrawer';
export { CrmStatusChip, OnboardingStatusChip, ResearchStatusChip, ScoreChip, TypeChip } from './StrategicChips';
export { answerOf, attempt } from './attempt';
export { useTranslation as useStrategicTranslation, fallbackT as strategicFallbackT, type Translate as StrategicT } from './i18n';
export { STRATEGIC_ENTITY_FRAGMENT, STRATEGIC_JOB_FRAGMENT } from './queries';
export type { ContactDetails, Entity as StrategicEntityRow, Job as StrategicJobRow } from './types';
