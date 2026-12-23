import { isGoogleMeetUrl } from '@duncit/regex';
import { useTranslation } from '../i18n';
import LinkedMeetingsPanel from './LinkedMeetingsPanel';

export interface OnboardingMeetingNotetakerProps {
  meetingId: string;
  /** The onboarding meeting's link; the note taker joins only a Google Meet one. */
  meetingLink: string | null | undefined;
  /** Who the meeting is with: the label the note taker meeting keeps. */
  label: string;
  basePath?: string;
}

/** An onboarding meeting's Note taker section: send the bot to its Meet link and list what it recorded. */
export default function OnboardingMeetingNotetaker({ meetingId, meetingLink, label, basePath }: Readonly<OnboardingMeetingNotetakerProps>) {
  const { t } = useTranslation();
  const url = meetingLink?.trim() ?? '';
  return (
    <LinkedMeetingsPanel
      source="ONBOARDING"
      link={{ kind: 'ONBOARDING_MEETING', entity_type: '', entity_id: meetingId, label }}
      basePath={basePath}
      meetingUrl={url}
      blockedReason={isGoogleMeetUrl(url) ? null : t('notetaker.linked.notMeet')}
      heading={t('notetaker.linked.onboardingTitle')}
      hint={t('notetaker.linked.onboardingHint')}
    />
  );
}
