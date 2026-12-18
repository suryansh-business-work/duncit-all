import {
  STRATEGIC_CRM_STATUS_KEY,
  STRATEGIC_CRM_STATUS_TONE,
  STRATEGIC_ONBOARDING_STATUS_KEY,
  STRATEGIC_ONBOARDING_STATUS_TONE,
  STRATEGIC_RESEARCH_STATUS_KEY,
  STRATEGIC_RESEARCH_STATUS_TONE,
  STRATEGIC_TYPE_KEY,
  strategicScoreTone,
} from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import type { StrategicType } from '@/features/strategic/strategicTypes';
import { useTranslation } from '@/hooks/useTranslation';

/** One chip per status, worded and coloured as the portals draw them. */

export function TypeChip({ type }: Readonly<{ type: StrategicType }>) {
  const { t } = useTranslation();
  return <ToneChip label={t(STRATEGIC_TYPE_KEY[type])} tone="default" />;
}

export function CrmStatusChip({
  status,
}: Readonly<{ status: keyof typeof STRATEGIC_CRM_STATUS_KEY }>) {
  const { t } = useTranslation();
  return (
    <ToneChip
      label={t(STRATEGIC_CRM_STATUS_KEY[status])}
      tone={STRATEGIC_CRM_STATUS_TONE[status]}
    />
  );
}

export function OnboardingStatusChip({
  status,
}: Readonly<{ status: keyof typeof STRATEGIC_ONBOARDING_STATUS_KEY }>) {
  const { t } = useTranslation();
  return (
    <ToneChip
      label={t(STRATEGIC_ONBOARDING_STATUS_KEY[status])}
      tone={STRATEGIC_ONBOARDING_STATUS_TONE[status]}
    />
  );
}

export function ResearchStatusChip({
  status,
}: Readonly<{ status: keyof typeof STRATEGIC_RESEARCH_STATUS_KEY }>) {
  const { t } = useTranslation();
  return (
    <ToneChip
      label={t(STRATEGIC_RESEARCH_STATUS_KEY[status])}
      tone={STRATEGIC_RESEARCH_STATUS_TONE[status]}
    />
  );
}

/** A score out of 100; one nobody has calculated says so instead of showing 0. */
export function ScoreChip({
  score,
  label,
}: Readonly<{ score: number | null | undefined; label: string }>) {
  const { t } = useTranslation();
  const value =
    score === null || score === undefined
      ? t('strategic.anchor.notScored')
      : String(Math.round(score));
  return <ToneChip label={`${label}: ${value}`} tone={strategicScoreTone(score)} />;
}
