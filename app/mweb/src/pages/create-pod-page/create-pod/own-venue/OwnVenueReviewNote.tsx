import { Alert, AlertTitle } from '@mui/material';
import { isOwnVenuePod } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';
import type { CreatePodForm } from '../create-pod.types';

/** Said again before Create Pod: the host deals with an external venue, and the
 * pod waits for Duncit's review. Native twin. */
export default function OwnVenueReviewNote({ form }: Readonly<{ form: CreatePodForm }>) {
  const { t } = useTranslation();
  const own = isOwnVenuePod({ pod_mode: form.watch('pod_mode'), venue_source: form.watch('venue_source') });
  return own ? (
    <Alert severity="warning" data-testid="own-venue-review-note">
      <AlertTitle>{t('mweb.createPod.ownVenue.rules.title')}</AlertTitle>
      {t('mweb.createPod.ownVenue.rules.talk')} {t('mweb.createPod.ownVenue.reviewNote')}
    </Alert>
  ) : null;
}
