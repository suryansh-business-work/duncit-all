import { grievanceStatusCopy } from '@duncit/i18n';
import { isGrievanceOpen, type TrackedGrievance } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { RiseItem } from '@/animations/RiseItem';

/** The signed-in person's own grievances — the RN twin of mWeb's card. */
export function MyGrievancesCard({ grievances }: Readonly<{ grievances: TrackedGrievance[] }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const statuses = grievanceStatusCopy(t);

  if (grievances.length === 0) return null;

  return (
    <SurfaceCard testID="my-grievances" gap={14}>
      <Text fontSize={16} fontWeight="600" color="$color">
        {t('grievance.mineTitle')}
      </Text>
      {grievances.map((row, index) => (
        <RiseItem key={row.grievance_no} index={index}>
          <YStack testID={`my-grievance-${row.grievance_no}`} gap={2}>
            <Text fontSize={13} fontWeight="600" color="$color">
              {statuses[row.status]}
            </Text>
            <Text fontSize={13} color="$color">
              {row.subject}
            </Text>
            <Text fontSize={12} color="$muted">
              {t('grievance.raisedOn', {
                vars: { number: row.grievance_no, date: formatDate(row.created_at) },
              })}
            </Text>
            <Text fontSize={12} color="$muted">
              {isGrievanceOpen(row.status)
                ? t('grievance.decideBy', { vars: { date: formatDate(row.redress_due_at) } })
                : row.resolution}
            </Text>
          </YStack>
        </RiseItem>
      ))}
    </SurfaceCard>
  );
}
