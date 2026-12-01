import { useCallback, useEffect, useState } from 'react';
import { Animated, RefreshControl, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { usePullRefresh } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import {
  useDynamicFields,
  type DynamicFieldRecord,
} from '@/features/dynamic-fields/useDynamicFields';
import { useRowDrag } from '@/features/dynamic-fields/useRowDrag';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { DragHandle } from './DragHandle';
import { DynamicFieldRow } from './DynamicFieldRow';

const SCOPE = 'crm-app/DynamicFieldsScreen';
/** The space between rows, which a dragged row has to cross too. */
const GAP = 8;

/**
 * CRM › Settings › Dynamic Fields — the custom fields shown on lead forms, in
 * the order the forms show them: add one, edit or delete it, switch it on or
 * off, and move it by its handle or up and down (the order is saved at once).
 */
export function DynamicFieldsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const fields = useDynamicFields();
  const [removing, setRemoving] = useState<DynamicFieldRecord | null>(null);
  const move = (from: number, to: number) =>
    fireAndForget(fields.move(from, to), logs.crmApp, SCOPE, 'move');
  const drag = useRowDrag(
    fields.rows.map((row) => row.id),
    GAP,
    move,
  );

  useEffect(() => {
    navigation.setOptions({ title: t('shell.nav.dynamicFields') });
  }, [navigation, t]);
  // Back from the editor: show what was saved.
  const { refetch } = fields;
  useFocusEffect(
    useCallback(() => fireAndForget(refetch(), logs.crmApp, SCOPE, 'focus'), [refetch]),
  );
  const pull = usePullRefresh(refetch, SCOPE);

  const confirmDelete = async () => {
    if (!removing) return;
    await fields.remove(removing);
    setRemoving(null);
  };

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        scrollEnabled={drag.dragging === null}
        contentContainerStyle={{ padding: 16, gap: GAP }}
        refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
        testID="dynamic-fields-list"
      >
        <YStack gap="$3" marginBottom="$2">
          <DuncitButton
            label={t('crm.managedynamicfieldspage.newField')}
            onPress={() => navigation.navigate('DynamicFieldEditor', {})}
            disabled={fields.busy}
            icon={<MaterialIcons name="add" size={20} color={theme.onPrimary?.val} />}
            testID="dynamic-fields-add"
          />
          {fields.error ? <AuthAlert message={fields.error} testID="dynamic-fields-error" /> : null}
        </YStack>
        {fields.rows.map((row, index) => (
          <Animated.View
            key={row.id}
            onLayout={(event) => drag.measure(row.id, event.nativeEvent.layout.height)}
            style={
              drag.dragging === row.id
                ? { zIndex: 1, opacity: 0.9, transform: [{ translateY: drag.offset }] }
                : undefined
            }
            testID={`dynamic-field-slot-${row.name}`}
          >
            <DynamicFieldRow
              row={row}
              index={index}
              count={fields.rows.length}
              busy={fields.busy}
              handle={
                <DragHandle
                  disabled={fields.busy || fields.rows.length < 2}
                  onStart={() => drag.start(row.id)}
                  onMove={drag.move}
                  onDrop={(dy) => drag.drop(row.id, dy)}
                  onCancel={drag.cancel}
                  testID={`dynamic-field-drag-${row.name}`}
                />
              }
              onMove={move}
              onToggle={() => fireAndForget(fields.toggle(row), logs.crmApp, SCOPE, 'toggle')}
              onEdit={() => navigation.navigate('DynamicFieldEditor', { id: row.id })}
              onDelete={() => setRemoving(row)}
            />
          </Animated.View>
        ))}
        {fields.rows.length === 0 ? (
          <StateView
            loading={fields.loading}
            error={fields.loadError}
            empty={t('crm.managedynamicfieldspage.empty')}
            onRetry={refetch}
          />
        ) : null}
      </ScrollView>
      <ConfirmDialog
        open={removing !== null}
        title={t('crm.managedynamicfieldspage.deleteDynamicField')}
        message={t('crm.managedynamicfieldspage.deleteMessage', {
          vars: { name: removing?.label ?? '' },
        })}
        confirmLabel={t('shell.common.delete')}
        cancelLabel={t('shell.common.cancel')}
        danger
        busy={fields.busy}
        onConfirm={() => fireAndForget(confirmDelete(), logs.crmApp, SCOPE, 'delete')}
        onCancel={() => setRemoving(null)}
        testID="dynamic-field-delete-dialog"
      />
    </YStack>
  );
}
