import { Chip } from '@mui/material';
import PublicIcon from '@mui/icons-material/Public';
import { useTranslation } from '@duncit/app-settings';
import type { OnboardingMeeting } from './queries';

interface Props {
  meeting: Pick<OnboardingMeeting, 'source' | 'is_guest'>;
}

/**
 * Marks a request raised on earnwith.duncit.com. A guest booking (no Duncit
 * account linked yet) is called out on its own: approving it needs the
 * applicant to have an account under the email they verified. In-app requests
 * carry no chip — they are the default.
 */
export default function MeetingSourceChip({ meeting }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!meeting.is_guest && meeting.source !== 'WEBSITE') return null;
  const label = meeting.is_guest ? t('onboarding.meetings.websiteGuest') : t('onboarding.meetings.website');
  return (
    <Chip
      size="small"
      variant="outlined"
      color={meeting.is_guest ? 'warning' : 'default'}
      icon={<PublicIcon aria-hidden="true" />}
      label={label}
      data-testid="meeting-source-chip"
      sx={{ fontWeight: 700, alignSelf: 'flex-start' }}
    />
  );
}
