import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { ToneChip } from '@/components/club-admin/ToneChip';
import { useClubWhatsappStatus } from '@/hooks/useClubWhatsappStatus';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PROBLEM_LABEL, TRIGGER_LABEL } from './clubWhatsapp.labels';
import { WhatsappSection, WhatsappSubheading } from './WhatsappSection';

/** No time yet — the same dash the MUI card prints. */
const NONE = '—';

/** What is waiting, what was held back as a repeat, what failed, and when each group may speak again. */
export function WhatsappStatusCard({ clubId }: Readonly<{ clubId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { primary, muted } = useThemeColors();
  const { status, error, retrying, retry } = useClubWhatsappStatus(
    clubId,
    t('mweb.common.somethingWentWrong'),
  );
  const when = (iso: string | null) => (iso ? formatDateTime(iso) : NONE);

  return (
    <WhatsappSection
      icon={<MaterialIcons name="monitor-heart" size={22} color={primary} />}
      title={t('directory.clubs.whatsapp.statusTitle')}
      testID="club-wa-status-card"
    >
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
        <XStack gap={8} flexWrap="wrap">
          <ToneChip
            label={`${t('directory.clubs.whatsapp.pending')}: ${status.pending}`}
            color={muted}
            testID="club-wa-pending"
          />
          <ToneChip
            label={`${t('directory.clubs.whatsapp.suppressed')}: ${status.suppressed}`}
            color={muted}
            testID="club-wa-suppressed"
          />
        </XStack>
      ) : null}
      {status?.destinations.map((destination) => (
        <YStack
          key={destination.destination_id}
          gap={4}
          testID={`club-wa-status-${destination.destination_id}`}
        >
          <Text fontSize={14} fontWeight="600" color="$color">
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
        </YStack>
      ))}
      {status && status.failed.length > 0 ? (
        <YStack gap={8}>
          <WhatsappSubheading title={t('directory.clubs.whatsapp.failedTitle')} />
          {status.failed.map((event) => {
            const label = `${t(TRIGGER_LABEL[event.trigger])} · ${when(event.created_at)}`;
            return (
              <XStack key={event.id} alignItems="center" gap={8}>
                <Text flex={1} fontSize={13} color="$color">
                  {label}
                </Text>
                <DuncitButton
                  label={t('directory.clubs.whatsapp.retry')}
                  accessibilityLabel={`${t('directory.clubs.whatsapp.retry')} ${label}`}
                  variant="outline"
                  size="sm"
                  icon={<MaterialIcons name="replay" size={16} color={primary} />}
                  disabled={retrying}
                  onPress={() => {
                    retry(event.id).catch(() => undefined);
                  }}
                  testID={`club-wa-retry-${event.id}`}
                />
              </XStack>
            );
          })}
        </YStack>
      ) : null}
    </WhatsappSection>
  );
}
