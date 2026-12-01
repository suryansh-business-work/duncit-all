import { Text, XStack, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';

import { RowTickBox } from '@/components/list-controls';
import { IconAction } from '@/components/settings-editors/IconAction';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';
import { promptLanguage, type PromptRow } from './promptFields';

interface Props {
  row: PromptRow;
  ticked: boolean;
  onTick: () => void;
  onOpen: () => void;
  onDelete: () => void;
}

/** One prompt as the portal's row shows it: name and description, language, Active, when it was made, and Delete. */
export function PromptCard({ row, ticked, onTick, onOpen, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const created = row.created_at
    ? `${t('shell.common.created')} ${formatDate(row.created_at)}`
    : null;
  return (
    <XStack {...SURFACE} padding="$2" gap="$1" alignItems="flex-start" testID={`prompt-${row.id}`}>
      <RowTickBox
        name={row.name}
        checked={ticked}
        onToggle={onTick}
        testID={`prompt-tick-${row.id}`}
      />
      <YStack
        flex={1}
        gap="$1"
        paddingVertical="$2"
        role="button"
        aria-label={t('crm.common.editNamed', { vars: { name: row.name } })}
        onPress={onOpen}
        pressStyle={{ opacity: 0.7 }}
        testID={`prompt-row-${row.id}`}
      >
        <XStack alignItems="center" gap="$2">
          <Text flex={1} fontWeight="700" numberOfLines={1}>
            {row.name}
          </Text>
          <ToneChip
            label={row.is_active ? t('crm.common.active') : t('crm.common.inactive')}
            tone={row.is_active ? 'success' : 'default'}
          />
        </XStack>
        <Text color="$muted" fontSize="$2" numberOfLines={2}>
          {[promptLanguage(t, row.language), row.description].filter(Boolean).join(' · ')}
        </Text>
        {created ? (
          <Text color="$muted" fontSize="$2">
            {created}
          </Text>
        ) : null}
      </YStack>
      <IconAction
        icon="delete"
        label={t('crm.common.deleteNamed', { vars: { name: row.name } })}
        onPress={onDelete}
        danger
        testID={`prompt-delete-${row.id}`}
      />
    </XStack>
  );
}
