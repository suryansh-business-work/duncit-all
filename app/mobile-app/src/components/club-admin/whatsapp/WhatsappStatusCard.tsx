import { Fragment } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { RowDivider } from '@/components/club-admin/NavRow';
import { useClubWhatsappStatus } from '@/hooks/useClubWhatsappStatus';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PROBLEM_LABEL, TRIGGER_LABEL } from './clubWhatsapp.labels';

/** No time yet — the same dash the MUI card prints. */
const NONE = '—';

/** One count as a tile: its name over the number. */
function CountTile({
  label,
  value,
  testID,
}: Readonly<{ label: string; value: number; testID: string }>) {
  return (
    <SurfaceCard flex={1} gap={4} testID={testID}>
      <Text fontSize={12} fontWeight="600" color="$muted">
        {label}
      </Text>
      <Text fontSize={20} fontWeight="700" color="$color">
        {value}
      </Text>
    </SurfaceCard>
  );
}

/** What is waiting, what was held back as a repeat, what failed, and when each group may speak again. */
export function WhatsappStatusCard({ clubId }: Readonly<{ clubId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { primary } = useThemeColors();
  const { status, error, retrying, retry } = useClubWhatsappStatus(
    clubId,
    t('mweb.common.somethingWentWrong'),
  );
  const when = (iso: string | null) => (iso ? formatDateTime(iso) : NONE);

  return (
    <YStack gap={12} testID="club-wa-status-card">
      {error ? (
        <YStack role="alert">
          <NoticeCard tone="danger" title={error} testID="club-wa-status-error" />
        </YStack>
      ) : null}
      {status?.global_paused ? (
        <NoticeCard
          tone="warning"
          title={t('directory.clubs.whatsapp.globalPaused')}
          testID="club-wa-global-paused"
        />
      ) : null}
      {status ? (
        <XStack gap={12}>
          <CountTile
            label={t('directory.clubs.whatsapp.pending')}
            value={status.pending}
            testID="club-wa-pending"
          />
          <CountTile
            label={t('directory.clubs.whatsapp.suppressed')}
            value={status.suppressed}
            testID="club-wa-suppressed"
          />
        </XStack>
      ) : null}
      {status?.destinations.map((destination) => (
        <SurfaceCard
          key={destination.destination_id}
          gap={8}
          testID={`club-wa-status-${destination.destination_id}`}
        >
          <Text fontSize={15} fontWeight="700" color="$color">
            {destination.group_name}
          </Text>
          <Text fontSize={13} color="$muted">
            {`${t('directory.clubs.whatsapp.lastSent')}: ${when(destination.last_sent_at)} · ${t('directory.clubs.whatsapp.nextEligible')}: ${when(destination.next_eligible_at)}`}
          </Text>
          {destination.account_problem ? (
            <NoticeCard
              tone="warning"
              title={t(PROBLEM_LABEL[destination.account_problem] ?? destination.account_problem)}
              testID={`club-wa-problem-${destination.destination_id}`}
            />
          ) : null}
          {destination.last_error && !destination.account_problem ? (
            <NoticeCard
              tone="danger"
              title={destination.last_error}
              testID={`club-wa-last-error-${destination.destination_id}`}
            />
          ) : null}
        </SurfaceCard>
      ))}
      {status && status.failed.length > 0 ? (
        <YStack gap={8} paddingTop={12}>
          <GroupLabel title={t('directory.clubs.whatsapp.failedTitle')} />
          <SurfaceCard paddingVertical={4}>
            {status.failed.map((event, index) => {
              const label = `${t(TRIGGER_LABEL[event.trigger])} · ${when(event.created_at)}`;
              return (
                <Fragment key={event.id}>
                  {index > 0 ? <RowDivider /> : null}
                  <XStack alignItems="center" gap={12} paddingVertical={8}>
                    <MaterialIcons name="error-outline" size={20} color={primary} />
                    <Text flex={1} fontSize={13} color="$color">
                      {label}
                    </Text>
                    <DuncitButton
                      label={t('directory.clubs.whatsapp.retry')}
                      accessibilityLabel={`${t('directory.clubs.whatsapp.retry')} ${label}`}
                      variant="soft"
                      size="sm"
                      icon={<MaterialIcons name="replay" size={16} color={primary} />}
                      disabled={retrying}
                      onPress={() => {
                        retry(event.id).catch(() => undefined);
                      }}
                      testID={`club-wa-retry-${event.id}`}
                    />
                  </XStack>
                </Fragment>
              );
            })}
          </SurfaceCard>
        </YStack>
      ) : null}
    </YStack>
  );
}
