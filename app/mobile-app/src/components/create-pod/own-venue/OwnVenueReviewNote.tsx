import { isOwnVenuePod } from '@duncit/utils';

import { WarningBanner } from '@/components/WarningBanner';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodForm } from '../create-pod.types';

/** Said again before Create Pod: the host deals with an external venue, and the
 * pod waits for Duncit's review. mWeb twin. */
export function OwnVenueReviewNote({ form }: Readonly<{ form: CreatePodForm }>) {
  const { t } = useTranslation();
  const own = isOwnVenuePod({
    pod_mode: form.watch('pod_mode'),
    venue_source: form.watch('venue_source'),
  });
  return own ? (
    <WarningBanner
      testID="own-venue-review-note"
      title={t('mweb.createPod.ownVenue.rules.title')}
      text={[t('mweb.createPod.ownVenue.rules.talk'), t('mweb.createPod.ownVenue.reviewNote')]}
    />
  ) : null;
}
