import { Fragment } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import type { StatusTone } from '@duncit/utils';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { LoadMoreButton } from '@/components/club-admin/LoadMoreButton';
import { RowDivider } from '@/components/club-admin/NavRow';
import { ToneChip } from '@/components/club-admin/ToneChip';
import { useToneColors } from '@/components/club-admin/tone';
import { useClubWhatsappLog, type ClubWhatsappLogRow } from '@/hooks/useClubWhatsappLog';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { WhatsappSection } from './WhatsappSection';

/** How a log status reads: delivered is good news, a failure is not, the rest is in between. */
function statusTone(status: string): StatusTone {
  if (status === 'FAILED') return 'error';
  if (status === 'SENT' || status === 'DELIVERED' || status === 'READ') return 'success';
  return 'default';
}

/** What a message was about: its first line, else the trigger that started it — the MUI table's "What" column. */
const whatOf = (row: ClubWhatsappLogRow): string =>
  row.text.split('\n').find(Boolean) ?? row.trigger;

function LogRow({ row, when }: Readonly<{ row: ClubWhatsappLogRow; when: string }>) {
  const { t } = useTranslation();
  const tones = useToneColors();
  return (
    <YStack gap={4} paddingVertical={10} testID={`club-wa-log-${row.id}`}>
      <XStack alignItems="center" gap={8}>
        <Text flex={1} fontSize={14} fontWeight="600" color="$color" numberOfLines={1}>
          {row.destination_name}
        </Text>
        <ToneChip label={row.status} color={tones[statusTone(row.status)]} />
      </XStack>
      <Text fontSize={13} color="$color" numberOfLines={2}>
        {whatOf(row)}
      </Text>
      {row.error ? (
        <Text fontSize={12} color="$danger">
          {row.error}
        </Text>
      ) : null}
      <Text fontSize={12} color="$muted">
        {`${when} · ${t('directory.clubs.whatsapp.col.by')}: ${row.initiated_by_name} · ${t('directory.clubs.whatsapp.col.events')}: ${row.event_count}`}
      </Text>
    </YStack>
  );
}

/** Every WhatsApp message of this club, from the one communication log: sent, failed, held back as a repeat. */
export function WhatsappLogCard({ clubId }: Readonly<{ clubId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { primary } = useThemeColors();
  const log = useClubWhatsappLog(clubId);
  const empty = !log.isLoading && !log.hasError && log.rows.length === 0;

  return (
    <WhatsappSection
      icon={<MaterialIcons name="history" size={22} color={primary} />}
      title={t('directory.clubs.whatsapp.logTitle')}
      testID="club-wa-log-card"
    >
      {log.isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="club-wa-log-loading"
          color="$primary"
        />
      ) : null}
      {log.hasError ? <LoadErrorNotice testID="club-wa-log-error" onRetry={log.refetch} /> : null}
      {empty ? (
        <Text testID="club-wa-log-empty" fontSize={14} color="$muted" textAlign="center">
          {t('directory.clubs.whatsapp.logEmpty')}
        </Text>
      ) : null}
      {log.rows.map((row, index) => (
        <Fragment key={row.id}>
          {index > 0 ? <RowDivider /> : null}
          <LogRow row={row} when={formatDateTime(row.created_at)} />
        </Fragment>
      ))}
      {log.hasMore ? (
        <LoadMoreButton testID="club-wa-log-more" busy={log.isLoadingMore} onPress={log.loadMore} />
      ) : null}
    </WhatsappSection>
  );
}
