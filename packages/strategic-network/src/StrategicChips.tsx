import { Chip } from '@mui/material';
import {
  STRATEGIC_CRM_STATUS_KEY,
  STRATEGIC_CRM_STATUS_TONE,
  STRATEGIC_ONBOARDING_STATUS_KEY,
  STRATEGIC_ONBOARDING_STATUS_TONE,
  STRATEGIC_RESEARCH_STATUS_KEY,
  STRATEGIC_RESEARCH_STATUS_TONE,
  NEARBY_TYPE_KEY,
  strategicScoreTone,
  type CrmStageTone,
  type NearbyAnchorType,
} from '@duncit/utils';
import type { StrategicCrmStatus, StrategicOnboardingStatus, StrategicResearchStatus } from '@duncit/gql-types';
import { useTranslation } from './i18n';

/** One chip per Strategic Onboarding status, so every screen words and colours them the same. */

const TYPE_COLOR = { HOST: 'success', VENUE: 'info', CREATOR: 'warning', COMMUNITY: 'secondary', ECOMM: 'default' } as const;

export function TypeChip({ type }: Readonly<{ type: NearbyAnchorType }>) {
  const { t } = useTranslation();
  return <Chip size="small" variant="outlined" color={TYPE_COLOR[type]} label={t(NEARBY_TYPE_KEY[type])} />;
}

export function CrmStatusChip({ status }: Readonly<{ status: StrategicCrmStatus }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={STRATEGIC_CRM_STATUS_TONE[status]} label={t(STRATEGIC_CRM_STATUS_KEY[status])} />;
}

const STAGE_COLOR = { PRIMARY: 'primary', INFO: 'info', ACCENT: 'info', SECONDARY: 'secondary', WARNING: 'warning', SUCCESS: 'success', ERROR: 'error', NEUTRAL: 'default' } as const satisfies Record<CrmStageTone, string>;

/** A lead's own stage, named and coloured as the CRM has it. */
export function CrmStageChip({ label, tone }: Readonly<{ label: string; tone: CrmStageTone }>) {
  return <Chip size="small" color={STAGE_COLOR[tone]} label={label} />;
}

export function OnboardingStatusChip({ status }: Readonly<{ status: StrategicOnboardingStatus }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={STRATEGIC_ONBOARDING_STATUS_TONE[status]} label={t(STRATEGIC_ONBOARDING_STATUS_KEY[status])} />;
}

export function ResearchStatusChip({ status }: Readonly<{ status: StrategicResearchStatus }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={STRATEGIC_RESEARCH_STATUS_TONE[status]} label={t(STRATEGIC_RESEARCH_STATUS_KEY[status])} />;
}

/** A score out of 100; one nobody has calculated says so instead of showing 0. */
export function ScoreChip({ score, label }: Readonly<{ score: number | null | undefined; label?: string }>) {
  const { t } = useTranslation();
  const value = score === null || score === undefined ? t('strategic.anchor.notScored') : String(Math.round(score));
  return <Chip size="small" variant="outlined" color={strategicScoreTone(score)} label={label ? `${label}: ${value}` : value} />;
}
