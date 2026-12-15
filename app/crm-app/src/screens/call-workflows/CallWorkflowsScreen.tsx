import { useCallback, useEffect, useRef } from 'react';
import { FlatList } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { fireAndForget, logs } from '@duncit/logs';
import { Text, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { useWorkflowDelete } from '@/features/call-workflows/useWorkflowDelete';
import { useWorkflowList } from '@/features/call-workflows/useWorkflowList';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { WorkflowCard } from './WorkflowCard';
import { WorkflowDeleteDialog } from './WorkflowDeleteDialog';

const SCOPE = 'crm-app/CallWorkflowsScreen';

/**
 * CRM › AI Call Prompts › Dynamic Content: the conversation workflows the AI
 * may enter on a call, searched on the server; switch one on or off from its
 * row, tap it to edit its steps, or delete it after a confirm.
 */
export function CallWorkflowsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const list = useWorkflowList();
  const { reload } = list;
  const refresh = useCallback(
    () => fireAndForget(reload(), logs.crmApp, SCOPE, 'reload'),
    [reload],
  );
  const removal = useWorkflowDelete(refresh);
  const label = t('crm.callWorkflow.nav');

  useEffect(() => {
    navigation.setOptions({ title: label });
  }, [navigation, label]);
  // Back from the editor: show what was saved or deleted (the first focus is the first read).
  const seen = useRef(false);
  const latest = useRef(refresh);
  latest.current = refresh;
  useFocusEffect(
    useCallback(() => {
      if (seen.current) latest.current();
      seen.current = true;
    }, []),
  );

  return (
    <YStack flex={1} backgroundColor="$background">
      <FlatList
        data={list.rows}
        keyExtractor={(row) => row.id}
        refreshing={false}
        onRefresh={refresh}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        testID="workflows-list"
        ListHeaderComponent={
          <YStack gap="$3" marginBottom="$2">
            <Text color="$muted">{t('crm.callWorkflow.intro')}</Text>
            <SearchBar
              value={list.search}
              onChange={list.setSearch}
              placeholder={t('crm.callWorkflow.search')}
              testID="workflows-search"
            />
            <DuncitButton
              label={t('crm.callWorkflow.add')}
              onPress={() => navigation.navigate('CallWorkflowEditor', {})}
              icon={<MaterialIcons name="add" size={20} color={theme.onPrimary?.val} />}
              testID="workflows-add"
            />
            {list.error ? <AuthAlert message={list.error} testID="workflows-error" /> : null}
          </YStack>
        }
        renderItem={({ item }) => (
          <WorkflowCard
            row={item}
            switching={list.switching === item.id}
            onOpen={() => navigation.navigate('CallWorkflowEditor', { id: item.id })}
            onActive={(isActive) =>
              fireAndForget(list.setActive(item, isActive), logs.crmApp, SCOPE, 'setActive')
            }
            onDelete={() => removal.ask(item)}
          />
        )}
        ListEmptyComponent={
          <StateView
            loading={list.loading}
            error={list.loadError}
            empty={t('crmApp.callWorkflow.empty')}
            onRetry={refresh}
          />
        }
      />
      <WorkflowDeleteDialog removal={removal} />
    </YStack>
  );
}
