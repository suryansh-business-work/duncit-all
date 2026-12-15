import { Text, XStack, YStack } from 'tamagui';

import { IconAction } from '@/components/settings-editors/IconAction';
import { SURFACE } from '@/components/surface';
import { Toggle } from '@/components/Toggle';
import type { WorkflowRow } from '@/features/call-workflows/useWorkflowList';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  row: WorkflowRow;
  /** Its switch is being saved. */
  switching: boolean;
  onOpen: () => void;
  onActive: (isActive: boolean) => void;
  onDelete: () => void;
}

/** One workflow as the portal's row shows it: name, when the AI picks it, the Active switch, Delete. */
export function WorkflowCard({ row, switching, onOpen, onActive, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack {...SURFACE} padding="$3" gap="$2" alignItems="center" testID={`workflow-${row.id}`}>
      <YStack
        flex={1}
        gap="$1"
        role="button"
        aria-label={t('crm.common.editNamed', { vars: { name: row.name } })}
        onPress={onOpen}
        pressStyle={{ opacity: 0.7 }}
        testID={`workflow-row-${row.id}`}
      >
        <Text fontWeight="700" numberOfLines={1}>
          {row.name}
        </Text>
        <Text color="$muted" fontSize="$2" numberOfLines={2}>
          {row.entry_conditions}
        </Text>
      </YStack>
      <Toggle
        checked={row.is_active}
        onChange={onActive}
        disabled={switching}
        label={t('crm.callWorkflow.activeToggle', { vars: { name: row.name } })}
        testID={`workflow-active-${row.id}`}
      />
      <IconAction
        icon="delete"
        label={t('crm.common.deleteNamed', { vars: { name: row.name } })}
        onPress={onDelete}
        danger
        testID={`workflow-delete-${row.id}`}
      />
    </XStack>
  );
}
