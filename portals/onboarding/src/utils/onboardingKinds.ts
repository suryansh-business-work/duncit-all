import type { useTranslation } from '@duncit/app-settings';

/**
 * The onboarding audiences a survey targets and a meeting books, in display
 * order. ONE list for the meeting schedule, the meeting drawer, the survey hub
 * and the survey builder, so a sixth audience is one row here instead of four
 * hand-kept label maps drifting apart.
 */
export const ONBOARDING_KINDS = ['VENUE', 'HOST', 'ECOMM', 'CLUB_ADMIN', 'FREELANCER'] as const;
export type OnboardingKind = (typeof ONBOARDING_KINDS)[number];

type Translate = ReturnType<typeof useTranslation>['t'];

const KIND_LABEL_KEYS: Record<OnboardingKind, string> = {
  VENUE: 'onboarding.common.venue',
  HOST: 'onboarding.common.host',
  ECOMM: 'onboarding.surveys.eCommerceBrand',
  CLUB_ADMIN: 'onboarding.common.clubAdmin',
  FREELANCER: 'onboarding.common.freelancer',
};

/** True for a value the server's SurveyKind enum knows. */
export const isOnboardingKind = (value: string | null | undefined): value is OnboardingKind =>
  !!value && (ONBOARDING_KINDS as readonly string[]).includes(value);

/** The localized audience name; an unknown kind reads as itself rather than blank. */
export const onboardingKindLabel = (kind: string, t: Translate): string =>
  isOnboardingKind(kind) ? t(KIND_LABEL_KEYS[kind]) : kind;
