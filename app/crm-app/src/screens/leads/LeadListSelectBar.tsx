import { Text, XStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE } from '@/constants/design';
import { TickBar, type ListSource } from '@/features/list-tools';
import type { LeadListRow } from '@/features/leads-list/listKinds';
import type { LeadSelection } from '@/features/leads-list/useLeadSelection';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  selection: LeadSelection;
  source: ListSource<LeadListRow>;
  /** A bulk delete of the ticked leads was started. */
  onStarted: () => void;
}

/** Pinned under the list while leads are selected: what to do first, then the ticked ones' actions. */
export function LeadListSelectBar({ selection, source, onStarted }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!selection.selecting) return null;
  if (selection.ticks.count === 0 || !source.table) {
    return (
      <XStack
        alignItems="center"
        gap="$2"
        minHeight={MOBILE.touch}
        paddingHorizontal="$3"
        paddingVertical="$2"
        backgroundColor="$surface"
        borderTopWidth={1}
        borderColor="$borderColor"
        testID="lead-select-hint"
      >
        <Text flex={1} color="$muted" role="status" aria-live="polite">
          {t('crmApp.leadList.selectHint')}
        </Text>
        <DuncitButton
          label={t('shell.common.cancel')}
          onPress={selection.stop}
          variant="ghost"
          size="sm"
          testID="lead-select-cancel"
        />
      </XStack>
    );
  }
  return (
    <TickBar
      ticks={selection.ticks}
      loadedIds={source.rows.map((row) => row.id)}
      table={source.table}
      label={source.label}
      onStarted={() => {
        selection.stop();
        onStarted();
      }}
      testID="lead-ticks"
    />
  );
}
