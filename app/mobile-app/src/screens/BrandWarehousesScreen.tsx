import { useState } from 'react';
import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ChoiceChip } from '@/components/brand-orders/ChoiceChip';
import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { DeskPrimaryAction } from '@/components/brand-studio/DeskPrimaryAction';
import { PickupRemovalDialog } from '@/components/brand-warehouses/PickupRemovalDialog';
import { SyncOutcomeNote } from '@/components/brand-warehouses/SyncOutcomeNote';
import { WarehouseDeskBody } from '@/components/brand-warehouses/WarehouseDeskBody';
import { WarehouseFormSheet } from '@/components/brand-warehouses/WarehouseFormSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useBrandWarehouses, type BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { usePickupActions } from '@/hooks/usePickupActions';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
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
  const { color: ink } = useThemeColors();
  const barRoom = useMeasuredHeight();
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
          paddingBottom: 48 + barRoom.height,
        }}
      >
        <YStack gap={16}>
          {!routeBrandId && desk.brands.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              aria-label={t('mweb.brandWarehouses.brand')}
            >
              <XStack gap={8}>
                {desk.brands.map((b) => (
                  <ChoiceChip
                    solid
                    key={b.id}
                    testID={`brand-warehouses-brand-${b.id}`}
                    label={b.brand_name}
                    active={b.id === desk.brandId}
                    onPress={() => desk.selectBrand(b.id)}
                  />
                ))}
              </XStack>
            </ScrollView>
          ) : null}
          <SurfaceCard flexDirection="row" gap={spacing.md} backgroundColor="$soft">
            <MaterialIcons name="info-outline" size={20} color={ink} />
            <Text flex={1} fontSize={13} color="$color" testID="brand-warehouses-review-notice">
              {t('partners.warehouses.reviewNotice')}
            </Text>
          </SurfaceCard>
          {desk.brandId ? (
            <DuncitButton
              label={t(desk.syncing ? 'mweb.brandWarehouses.syncing' : 'mweb.brandWarehouses.sync')}
              variant="soft"
              tone="neutral"
              size="lg"
              fullWidth
              icon={<MaterialIcons name="sync" size={20} color={ink} />}
              loading={desk.syncing}
              testID="brand-warehouses-sync"
              onPress={() => fireAndForget(desk.sync())}
            />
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
      {desk.brandId ? (
        <DeskPrimaryAction
          label={t('partners.warehouses.add')}
          disabled={actions.busy}
          testID="brand-warehouses-add"
          onPress={() => setEditing('new')}
          onLayout={barRoom.onLayout}
        />
      ) : null}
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
