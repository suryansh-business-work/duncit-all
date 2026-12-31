import type { ComponentProps } from 'react';
import { Chip, Stack } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { DuncitButton } from '@duncit/buttons';
import { useNavigate } from 'react-router';
import { SUPPORT_FLAGS } from '@duncit/utils';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useTranslation } from '../../i18n/useTranslation';
import type PodDetailAccordions from '../pod-details-page/PodDetailAccordions';

interface PodHashtagsAndSupportProps {
  pod: ComponentProps<typeof PodDetailAccordions>['pod'];
}

/** The pod's hashtags and the "contact support" door pre-filled with this pod. */
export default function PodHashtagsAndSupport({ pod }: Readonly<PodHashtagsAndSupportProps>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // The door opens a new ticket, so it goes while ticket creation is switched off.
  const ticketOpenOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  const supportSubject = `Support - ${pod.pod_title}`;
  return (
    <>
      {pod.pod_hashtag?.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
          {pod.pod_hashtag.map((t: string) => (
            <Chip key={t} size="small" data-testid={`pod-details-hashtag-${t}`} label={`#${t}`} />
          ))}
        </Stack>
      )}

      {ticketOpenOn && (
        <DuncitButton
          variant="text"
          fullWidth
          endIcon={<ChevronRightIcon />}
          data-testid="pod-details-contact-support"
          onClick={() =>
            navigate(
              `/support/tickets?category=BOOKING&podId=${pod.id}&podTitle=${encodeURIComponent(pod.pod_title)}&subject=${encodeURIComponent(supportSubject)}`
            )
          }
          sx={{
            minHeight: 56,
            px: 0,
            justifyContent: 'space-between',
            color: 'text.primary',
            fontSize: 16,
            fontWeight: 500,
            '& .MuiButton-endIcon': { mr: 0, color: 'text.secondary' },
            '& .MuiButton-endIcon > svg': { fontSize: 24 },
          }}
        >
          {t('mweb.podDetails.contactSupport')}
        </DuncitButton>
      )}
    </>
  );
}
