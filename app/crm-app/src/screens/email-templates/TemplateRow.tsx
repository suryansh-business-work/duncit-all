import { Text, XStack, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';

import { IconButton } from '@/components/email-templates/IconButton';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { targetLabel } from '@/features/email-templates/targets';
import { useTranslation } from '@/hooks/useTranslation';

export interface TemplateRowData {
  template_id: string;
  slug: string;
  name: string;
  subject: string;
  target: string;
  is_active: boolean;
  updated_at?: string | null;
  created_at?: string | null;
}

interface Props {
  row: TemplateRowData;
  onOpen: () => void;
  onDelete: () => void;
}

/** One template as the portal's table row shows it: name, slug, audience, subject, Active, when it changed and when it was made. */
export function TemplateRow({ row, onOpen, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const dates = [
    row.updated_at ? `${t('shell.common.updated')} ${formatDate(row.updated_at)}` : '',
    row.created_at ? `${t('shell.common.created')} ${formatDate(row.created_at)}` : '',
  ].filter(Boolean);
  return (
    <XStack
      {...SURFACE}
      role="button"
      aria-label={t('crm.common.editNamed', { vars: { name: row.name } })}
      onPress={onOpen}
      pressStyle={{ backgroundColor: '$soft' }}
      gap="$2"
      alignItems="flex-start"
      testID={`template-row-${row.template_id}`}
    >
      <YStack flex={1} gap="$1">
        <XStack alignItems="center" gap="$2">
          <Text flex={1} fontWeight="700" numberOfLines={1}>
            {row.name}
          </Text>
          <ToneChip
            label={row.is_active ? t('crm.common.active') : t('crm.common.inactive')}
            tone={row.is_active ? 'success' : 'default'}
          />
        </XStack>
        <Text color="$muted" fontSize="$2" numberOfLines={1}>
          {row.slug}
        </Text>
        <Text numberOfLines={2}>{row.subject}</Text>
        <XStack alignItems="center" gap="$2" flexWrap="wrap">
          <ToneChip label={targetLabel(t, row.target)} tone="info" />
          {dates.map((date) => (
            <Text key={date} color="$muted" fontSize="$2">
              {date}
            </Text>
          ))}
        </XStack>
      </YStack>
      <IconButton
        icon="delete-outline"
        tone="danger"
        label={t('crm.common.deleteNamed', { vars: { name: row.name } })}
        onPress={onDelete}
        testID={`template-delete-${row.template_id}`}
      />
    </XStack>
  );
}
