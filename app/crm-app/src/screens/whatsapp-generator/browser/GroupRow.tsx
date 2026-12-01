import { Spinner, Text, XStack, YStack } from 'tamagui';

import { IconButton } from '@/components/mobile/IconButton';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { waWhen } from '@/features/wa/when';
import type { GroupRowData } from '@/features/whatsapp-generator/types';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

interface Props {
  row: GroupRowData;
  /** The linked accounts that are in it, in words. */
  accounts: string;
  /** Reading members needs a connected account. */
  canRefresh: boolean;
  refreshing: boolean;
  onOpen: () => void;
  onRefresh: () => void;
}

/** "Label: value" for what is known, nothing for what is not. */
function factLines(t: Translate, row: GroupRowData, accounts: string): string[] {
  const facts: [string, string | number | null | undefined][] = [
    [t('crmWaGen.groups.colCommunity'), row.community_name],
    [t('crmWaGen.groups.colMembers'), row.members_count],
    [t('crmWaGen.groups.colVisible'), row.visible_members],
    [t('crmWaGen.accounts.column'), accounts],
    [t('crmWaGen.groups.colCity'), row.ai_city],
    [t('crmWaGen.groups.colArea'), row.ai_area],
    [t('crmWaGen.groups.colTopic'), row.ai_topic],
    [t('crmWaGen.groups.colType'), row.ai_user_type],
    [t('crmWaGen.groups.colTags'), row.ai_tags.join(', ')],
    [t('crmWaGen.groups.colCreated'), row.group_created_at && waWhen(t, row.group_created_at)],
    [t('crmWaGen.groups.colSynced'), row.synced_at && waWhen(t, row.synced_at)],
  ];
  return facts
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([label, value]) => `${label}: ${value}`);
}

/** One group: its size, what AI read in its name, and reading its members again. */
export function GroupRow({
  row,
  accounts,
  canRefresh,
  refreshing,
  onOpen,
  onRefresh,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack {...SURFACE} padding={0} alignItems="flex-start" testID={`wa-group-${row.id}`}>
      <YStack
        flex={1}
        role="button"
        aria-label={row.name}
        onPress={onOpen}
        padding="$3"
        gap="$1"
        pressStyle={{ opacity: 0.7 }}
        testID={`wa-group-${row.id}-open`}
      >
        <Text fontWeight="700">{row.name || t('crmApp.common.dash')}</Text>
        {factLines(t, row, accounts).map((line) => (
          <Text key={line} color="$muted" fontSize="$2">
            {line}
          </Text>
        ))}
        <XStack gap="$1.5" flexWrap="wrap">
          {row.is_announce ? (
            <ToneChip label={t('crmWaGen.groups.colAnnounce')} tone="warning" />
          ) : null}
          {row.is_admin ? <ToneChip label={t('crmWaGen.groups.colAdmin')} tone="info" /> : null}
        </XStack>
      </YStack>
      {refreshing ? (
        <YStack width={MOBILE.touch} height={MOBILE.touch} justifyContent="center">
          <Spinner color="$accentText" testID={`wa-group-${row.id}-busy`} />
        </YStack>
      ) : (
        <IconButton
          icon={{ name: 'refresh' }}
          label={t('crmWaGen.groups.refresh', { vars: { name: row.name } })}
          onPress={onRefresh}
          disabled={!canRefresh}
          testID={`wa-group-${row.id}-refresh`}
        />
      )}
    </XStack>
  );
}
