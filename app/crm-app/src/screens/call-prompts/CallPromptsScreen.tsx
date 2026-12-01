import { useCallback, useEffect, useMemo } from 'react';
import { FlatList } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ListControls, useServerList } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { useTableSettled } from '@/features/background-jobs/useBackgroundJobs';
import { ListToolsButton, TickBar, useRowTicks } from '@/features/list-tools';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import { CrmAppCallPromptsDocument } from '@/graphql/callPrompts';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { PromptCard } from './PromptCard';
import { PromptDeleteDialog } from './PromptDeleteDialog';
import { promptColumns, promptFields, type PromptRow } from './promptFields';
import { usePromptDelete } from './usePromptDelete';

const TABLE = 'crmCallPromptsTable';

const fetchPrompts = async (query: TableQueryInput) => {
  const { crmCallPromptsTable } = await gqlRequest(CrmAppCallPromptsDocument, { query });
  return { rows: crmCallPromptsTable.rows, total: crmCallPromptsTable.total };
};

/**
 * CRM › AI Call Prompts › Static Content: every prompt, searched, sorted and
 * filtered on the server; tap one to edit it, delete it from its row, or tick
 * several and delete them together.
 */
export function CallPromptsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const fields = useMemo(() => promptFields(t), [t]);
  const columns = useMemo(() => promptColumns(t), [t]);
  const label = t('shell.nav.staticContent');
  const prompts = useServerList<PromptRow>({
    id: 'crm-call-prompts',
    label,
    table: TABLE,
    fetchRows: fetchPrompts,
    columns,
    scope: 'crm-app/CallPromptsScreen',
  });
  const { reload } = prompts;
  const ticks = useRowTicks(prompts.viewKey);
  const removal = usePromptDelete(reload);
  useTableSettled(TABLE, reload);

  useEffect(() => {
    navigation.setOptions({ title: label });
  }, [navigation, label]);
  // Back from the editor: show what was saved or deleted.
  useFocusEffect(useCallback(() => reload(), [reload]));

  return (
    <YStack flex={1} backgroundColor="$background">
      <FlatList
        data={prompts.rows}
        keyExtractor={(row) => row.id}
        onEndReached={prompts.loadMore}
        onEndReachedThreshold={0.4}
        {...prompts.pull}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        testID="prompts-list"
        ListHeaderComponent={
          <YStack gap="$3" marginBottom="$2">
            <ListControls
              fields={fields}
              controls={prompts.controls}
              searchPlaceholder={t('crm.callPrompts.search')}
              trailing={
                <ListToolsButton
                  source={prompts.source}
                  onChanged={reload}
                  testID="prompts-tools"
                />
              }
              testID="prompts"
            />
            <DuncitButton
              label={t('crm.callPrompts.add')}
              onPress={() => navigation.navigate('CallPromptEditor', {})}
              icon={<MaterialIcons name="add" size={20} color={theme.onPrimary?.val} />}
              testID="prompts-add"
            />
          </YStack>
        }
        renderItem={({ item }) => (
          <PromptCard
            row={item}
            ticked={ticks.has(item.id)}
            onTick={() => ticks.toggle(item.id)}
            onOpen={() => navigation.navigate('CallPromptEditor', { id: item.id })}
            onDelete={() => removal.ask(item)}
          />
        )}
        ListEmptyComponent={
          <StateView
            loading={prompts.loading}
            error={prompts.error}
            empty={t('crm.callPrompts.empty')}
            onRetry={reload}
          />
        }
        ListFooterComponent={
          prompts.rows.length > 0 ? (
            <StateView loading={prompts.loading} error={prompts.error} onRetry={reload} inline />
          ) : null
        }
      />
      <TickBar
        ticks={ticks}
        loadedIds={prompts.rows.map((row) => row.id)}
        table={{ name: TABLE, variables: prompts.source.table?.variables ?? {} }}
        label={label}
        onStarted={reload}
        testID="prompts-ticks"
      />
      <PromptDeleteDialog removal={removal} />
    </YStack>
  );
}
