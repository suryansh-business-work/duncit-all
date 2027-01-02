import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ChoiceChip } from '@/components/brand-orders/ChoiceChip';
import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { PickupRemovalDialog } from '@/components/brand-warehouses/PickupRemovalDialog';
import { SyncOutcomeNote } from '@/components/brand-warehouses/SyncOutcomeNote';
import { WarehouseDeskBody } from '@/components/brand-warehouses/WarehouseDeskBody';
import { WarehouseFormSheet } from '@/components/brand-warehouses/WarehouseFormSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useBrandWarehouses, type BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { usePickupActions } from '@/hooks/usePickupActions';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The pickup address in the sheet: an existing one, or `new`. */
type Editing = BrandWarehouse | 'new' | null;

/**
 * Brand Studio → Pickup Addresses (/products/warehouses): a brand's pickup
 * addresses with their review and ShipRocket standing, added, edited, made
 * primary, switched on or off and deleted here, and a sync that checks them
 * against ShipRocket. With a `brandId` it is that brand's settings, as the
 * Partner app's brand Settings page; otherwise the partner picks the brand.
 */
export function BrandWarehousesScreen() {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const routeBrandId = useRoute<RouteProp<RootStackParamList, 'BrandWarehouses'>>().params?.brandId;
  const desk = useBrandWarehouses(routeBrandId);
  const actions = usePickupActions(desk.brandId, desk.reload);
  const [editing, setEditing] = useState<Editing>(null);
  const editingWarehouse = editing === 'new' ? null : editing;
  const { removal } = actions;

  return (
    <StackScreen title={t('mweb.studioOptions.brandWarehouses')} testID="brand-warehouses-screen">
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <YStack gap={16}>
          {!routeBrandId && desk.brands.length > 1 ? (
            <YStack gap={8}>
              <Text fontSize={12} fontWeight="600" color="$muted">
                {t('mweb.brandWarehouses.brand')}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <XStack gap={8}>
                  {desk.brands.map((b) => (
                    <ChoiceChip
                      key={b.id}
                      testID={`brand-warehouses-brand-${b.id}`}
                      label={b.brand_name}
                      active={b.id === desk.brandId}
                      onPress={() => desk.selectBrand(b.id)}
                    />
                  ))}
                </XStack>
              </ScrollView>
            </YStack>
          ) : null}
          <Text fontSize={13} color="$muted" testID="brand-warehouses-review-notice">
            {t('partners.warehouses.reviewNotice')}
          </Text>
          {desk.brandId ? (
            <XStack gap={8} flexWrap="wrap">
              <DuncitButton
                label={t('partners.warehouses.add')}
                size="sm"
                disabled={actions.busy}
                icon={<MaterialIcons name="add" size={16} color={onPrimary} />}
                testID="brand-warehouses-add"
                onPress={() => setEditing('new')}
              />
              <DuncitButton
                label={t(
                  desk.syncing ? 'mweb.brandWarehouses.syncing' : 'mweb.brandWarehouses.sync',
                )}
                variant="outline"
                size="sm"
                loading={desk.syncing}
                testID="brand-warehouses-sync"
                onPress={() => fireAndForget(desk.sync())}
              />
            </XStack>
          ) : null}
          <SyncOutcomeNote syncError={desk.syncError} result={desk.outcome} />
          <DeskNotice notice={actions.notice} testID="brand-warehouses-notice" />
          <WarehouseDeskBody
            isLoading={desk.isLoading}
            error={desk.error}
            brandId={desk.brandId}
            warehouses={desk.warehouses}
            busy={actions.busy}
            onRetry={desk.retry}
            onEdit={setEditing}
            onDelete={actions.askDelete}
            onSetDefault={(w) => fireAndForget(actions.makeDefault(w))}
            onToggleActive={(w, active) => fireAndForget(actions.toggleActive(w, active))}
          />
        </YStack>
      </RefreshScrollView>
      {editing ? (
        <WarehouseFormSheet
          warehouse={editingWarehouse}
          busy={actions.busy}
          onSave={(values) => actions.save(editingWarehouse?.id ?? null, values)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {removal ? (
        <PickupRemovalDialog
          brandId={desk.brandId}
          target={removal}
          busy={actions.busy}
          onCancel={actions.cancelRemoval}
          onConfirm={() => fireAndForget(actions.confirmRemoval(removal))}
          onOpenProduct={(productId) => {
            actions.cancelRemoval();
            navigation.navigate('BrandProductDetail', { brandId: desk.brandId, productId });
          }}
        />
      ) : null}
    </StackScreen>
  );
}
