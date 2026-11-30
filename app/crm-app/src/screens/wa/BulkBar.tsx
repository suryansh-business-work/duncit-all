import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import type { IconName } from '@/components/mobile/EmptyState';
import { MOBILE } from '@/constants/design';
import type { Selection } from '@/features/wa/useSelection';

export interface BulkAction {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  danger?: boolean;
}

interface Props {
  label: string;
  /** How many are picked, in words. */
  status: string;
  selection: Pick<Selection, 'all' | 'count' | 'total' | 'selectAll' | 'clear'>;
  /** Left out when a list has no "all matching". */
  selectAllLabel?: string;
  /** Left out when rows cannot be picked by number. */
  selectRows?: { label: string; onPress: () => void };
  clearLabel: string;
  actions: readonly BulkAction[];
  /** Why one of the actions is off. */
  note?: string;
  testID: string;
}

/** Pinned under a list: how many rows are picked, every match at once, and what can be done with them. */
export function BulkBar({
  label,
  status,
  selection,
  selectAllLabel,
  selectRows,
  clearLabel,
  actions,
  note,
  testID,
}: Readonly<Props>) {
  const theme = useTheme();
  const { all, count, total } = selection;
  const ink = (action: BulkAction) => (action.danger ? theme.danger?.val : theme.accentText?.val);
  return (
    <YStack
      role="region"
      aria-label={label}
      backgroundColor="$surface"
      borderTopWidth={1}
      borderColor="$borderColor"
      paddingVertical="$2"
      gap="$2"
      testID={testID}
    >
      <XStack alignItems="center" gap="$2" paddingHorizontal="$3" flexWrap="wrap">
        <Text
          flex={1}
          fontWeight="700"
          role="status"
          aria-live="polite"
          testID={`${testID}-status`}
        >
          {status}
        </Text>
        {selectAllLabel && !all && total > 0 ? (
          <DuncitButton
            label={selectAllLabel}
            onPress={selection.selectAll}
            variant="ghost"
            size="sm"
            testID={`${testID}-all`}
          />
        ) : null}
        {selectRows && total > 0 ? (
          <DuncitButton
            label={selectRows.label}
            onPress={selectRows.onPress}
            variant="ghost"
            size="sm"
            testID={`${testID}-rows`}
          />
        ) : null}
        {count > 0 ? (
          <DuncitButton
            label={clearLabel}
            onPress={selection.clear}
            variant="ghost"
            size="sm"
            testID={`${testID}-clear`}
          />
        ) : null}
      </XStack>
      {count > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: MOBILE.gutter, gap: 8 }}
        >
          {actions.map((action) => (
            <DuncitButton
              key={action.key}
              label={action.label}
              icon={<MaterialIcons name={action.icon} size={MOBILE.iconSm} color={ink(action)} />}
              onPress={action.onPress}
              variant="outline"
              tone={action.danger ? 'danger' : 'primary'}
              size="sm"
              disabled={action.disabled}
              loading={action.loading}
              testID={`${testID}-${action.key}`}
            />
          ))}
        </ScrollView>
      ) : null}
      {note ? (
        <Text color="$muted" fontSize="$2" paddingHorizontal="$3">
          {note}
        </Text>
      ) : null}
    </YStack>
  );
}
