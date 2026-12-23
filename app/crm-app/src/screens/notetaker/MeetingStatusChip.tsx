import { ToneChip } from '@/components/ToneChip';
import { statusTone } from '@/features/notetaker/meetingRules';
import type { NotetakerStatus } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

/** The portal's status words (literal keys, so the localization gate sees them). */
const LABEL: Record<NotetakerStatus, (t: Translate) => string> = {
  SCHEDULED: (t) => t('notetaker.status.SCHEDULED'),
  QUEUED: (t) => t('notetaker.status.QUEUED'),
  JOINING: (t) => t('notetaker.status.JOINING'),
  WAITING_ADMISSION: (t) => t('notetaker.status.WAITING_ADMISSION'),
  RECORDING: (t) => t('notetaker.status.RECORDING'),
  PROCESSING: (t) => t('notetaker.status.PROCESSING'),
  COMPLETED: (t) => t('notetaker.status.COMPLETED'),
  FAILED: (t) => t('notetaker.status.FAILED'),
  CANCELLED: (t) => t('notetaker.status.CANCELLED'),
};

export const statusLabel = (status: NotetakerStatus, t: Translate) => LABEL[status](t);

/** Where a meeting is (Waiting for admission, Recording, Processing…), in its tone. */
export function MeetingStatusChip({
  status,
  testID,
}: Readonly<{ status: NotetakerStatus; testID?: string }>) {
  const { t } = useTranslation();
  return <ToneChip label={statusLabel(status, t)} tone={statusTone(status)} testID={testID} />;
}
