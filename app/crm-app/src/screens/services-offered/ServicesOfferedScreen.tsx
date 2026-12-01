import { useCallback, useEffect, useMemo } from 'react';
import { FlatList } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { ListControls } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { useTableSettled } from '@/features/background-jobs/useBackgroundJobs';
import { ListToolsButton, TickBar, useRowTicks } from '@/features/list-tools';
import { toEditableService } from '@/features/services-offered/serviceOffered';
import { SERVICES_TABLE, useServicesOffered } from '@/features/services-offered/useServicesOffered';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { serviceColumns, serviceFields } from './serviceFields';
import { ServiceOfferedCard } from './ServiceOfferedCard';

const SCOPE = 'crm-app/ServicesOfferedScreen';

/**
 * CRM › Data › Services Offered — the portal page on a phone: service titles
 * filed under Super → Category → Sub, searched, sorted and filtered on the
 * server, read page by page; add (several titles at once), edit, delete after
 * a confirm, and tick several to delete together.
 */
export function ServicesOfferedScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const label = t('shell.nav.servicesOffered');
  const fields = useMemo(() => serviceFields(t), [t]);
  const columns = useMemo(() => serviceColumns(t), [t]);
  const list = useServicesOffered({
    label,
    columns,
    saveFailed: t('crmApp.common.saveFailed'),
  });
  const { reload, removing, controls } = list;
  const ticks = useRowTicks(list.viewKey);
  const narrowed = controls.search.trim() !== '' || controls.filters.length > 0;
  useTableSettled(SERVICES_TABLE, reload);

  useEffect(() => {
    navigation.setOptions({ title: label });
  }, [navigation, label]);
  // Back from add or edit: show what was saved.
  useFocusEffect(useCallback(() => reload(), [reload]));

  return (
    <YStack flex={1} backgroundColor="$background">
      <FlatList
        data={list.rows}
        testID="services-list"
        keyExtractor={(row) => row.id}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        {...list.pull}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <YStack gap="$3" marginBottom="$2">
            <Text color="$muted">{t('crm.data.servicesOfferedIntro')}</Text>
            <ListControls
              fields={fields}
              controls={controls}
              searchPlaceholder={t('crm.data.searchServices')}
              trailing={
                <ListToolsButton source={list.source} onChanged={reload} testID="services-tools" />
              }
              testID="services"
            />
            <DuncitButton
              label={t('crm.data.addServiceOffered')}
              onPress={() => navigation.navigate('ServiceOfferedEditor', {})}
              icon={<MaterialIcons name="add" size={20} color={theme.onPrimary?.val} />}
              testID="services-add"
            />
          </YStack>
        }
        renderItem={({ item }) => (
          <ServiceOfferedCard
            row={item}
            ticked={ticks.has(item.id)}
            onTick={() => ticks.toggle(item.id)}
            onEdit={() =>
              navigation.navigate('ServiceOfferedEditor', { service: toEditableService(item) })
            }
            onDelete={() => list.askDelete(item)}
          />
        )}
        ListEmptyComponent={
          <StateView
            loading={list.loading}
            error={list.error}
            empty={narrowed ? t('crm.data.noMatchesForYourSearch') : t('crm.data.noServicesYet')}
            onRetry={reload}
          />
        }
        ListFooterComponent={
          list.rows.length > 0 ? (
            <StateView loading={list.loading} error={list.error} onRetry={reload} inline />
          ) : null
        }
      />
      <TickBar
        ticks={ticks}
        loadedIds={list.rows.map((row) => row.id)}
        table={{ name: SERVICES_TABLE, variables: list.source.table?.variables ?? {} }}
        label={label}
        onStarted={reload}
        testID="services-ticks"
      />
      {removing ? (
        <ConfirmDialog
          open
          title={t('crm.common.deleteService')}
          message={t('crm.data.deleteServiceMessage', { vars: { title: removing.title } })}
          confirmLabel={t('shell.common.delete')}
          cancelLabel={t('shell.common.cancel')}
          danger
          busy={list.deleting}
          error={list.deleteError}
          onConfirm={() =>
            fireAndForget(list.confirmDelete(removing), logs.crmApp, SCOPE, 'delete')
          }
          onCancel={() => list.askDelete(null)}
          testID="service-delete-dialog"
        />
      ) : null}
    </YStack>
  );
}
