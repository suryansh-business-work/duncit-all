import { ToneChip } from '@/components/brand-orders/ToneChip';
import { CatalogDeletionStatus } from '@/generated/graphql/graphql';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Where an open deletion request stands: under review, waiting on something, or
 * scheduled. Nothing without one. RN twin of the Partner app's DeletionStateChip.
 */
export function DeletionChip({ request }: Readonly<{ request: DeletionRequestRow | null }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  if (!request) return null;
  const waiting = { vars: { reason: request.blocked_reason } };
  let label = t('partners.deletionRequest.chipScheduled', {
    vars: { date: formatDate(request.scheduled_for) },
  });
  if (request.blocked_reason) label = t('partners.deletionRequest.chipWaiting', waiting);
  if (request.status === CatalogDeletionStatus.Pending)
    label = t('partners.deletionRequest.chipPending');
  const settled = request.status === CatalogDeletionStatus.Approved && !request.blocked_reason;
  return <ToneChip label={label} tone={settled ? 'failed' : 'pending'} testID="deletion-chip" />;
}
