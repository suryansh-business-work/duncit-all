import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppSwitch } from '@/components/AppSwitch';
import { ToneChip } from '@/components/brand-orders/ToneChip';
import { WarehouseRow } from '@/components/brand-orders/WarehouseRow';
import type { BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export interface WarehouseCardProps {
  warehouse: BrandWarehouse;
  busy: boolean;
  onEdit: (warehouse: BrandWarehouse) => void;
  onDelete: (warehouse: BrandWarehouse) => void;
  onSetDefault: (warehouse: BrandWarehouse) => void;
  /** Switch the address on, or ask to switch it off. */
  onToggleActive: (warehouse: BrandWarehouse, active: boolean) => void;
}

interface IconActionProps {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  tint: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}

function IconAction({ icon, label, tint, disabled, onPress, testID }: Readonly<IconActionProps>) {
  return (
    <XStack
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      tabIndex={0}
      padding={8}
      opacity={disabled ? 0.4 : 1}
      pressStyle={disabled ? undefined : PRESS_STYLE.row}
      onPress={disabled ? undefined : onPress}
      testID={testID}
    >
      <MaterialIcons name={icon} size={20} color={tint} />
    </XStack>
  );
}

/**
 * One pickup address: its summary, review and ShipRocket standing (WarehouseRow),
 * what being inactive or unapproved means for the partner, and its actions —
 * active/inactive, primary, edit, delete. RN twin of the Partner app's WarehouseCard.
 */
export function WarehouseCard({
  warehouse: w,
  busy,
  onEdit,
  onDelete,
  onSetDefault,
  onToggleActive,
}: Readonly<WarehouseCardProps>) {
  const { t } = useTranslation();
  const { color, danger, primary } = useThemeColors();
  const name = w.nickname;
  const active = w.is_active !== false;
  let reviewHint: string | null = null;
  if (w.review_status === 'REJECTED') reviewHint = t('partners.warehouses.rejectedHint');
  else if (w.review_status !== 'APPROVED') reviewHint = t('partners.warehouses.pendingHint');

  return (
    <YStack opacity={active ? 1 : 0.85} testID={`pickup-card-${w.id}`}>
      <WarehouseRow warehouse={w} />
      <YStack gap={6} paddingHorizontal={16} paddingBottom={12}>
        {active ? null : (
          <XStack>
            <ToneChip
              label={t('partners.warehouses.inactive')}
              tone="neutral"
              testID={`pickup-inactive-${w.id}`}
            />
          </XStack>
        )}
        <Text fontSize={12} color="$muted">
          {[w.contact_name, w.phone, w.email].filter(Boolean).join(' · ')}
        </Text>
        {reviewHint ? (
          <Text
            fontSize={12}
            color={w.review_status === 'REJECTED' ? '$danger' : '$muted'}
            testID={`pickup-review-hint-${w.id}`}
          >
            {reviewHint}
          </Text>
        ) : null}
        {active ? null : (
          <Text fontSize={12} color="$muted">
            {t('partners.warehouses.inactiveHint')}
          </Text>
        )}
        <XStack alignItems="center" justifyContent="space-between" gap={8}>
          <XStack alignItems="center" gap={8}>
            <AppSwitch
              value={active}
              disabled={busy}
              onValueChange={(next) => onToggleActive(w, next)}
              accessibilityLabel={t(
                active
                  ? 'partners.warehouses.activeToggleAria'
                  : 'partners.warehouses.inactiveToggleAria',
                {
                  vars: { name },
                },
              )}
              testID={`pickup-active-${w.id}`}
            />
            <Text fontSize={12} color="$muted">
              {t(active ? 'partners.warehouses.active' : 'partners.warehouses.inactive')}
            </Text>
          </XStack>
          <XStack>
            <IconAction
              icon={w.is_default ? 'star' : 'star-border'}
              label={t('partners.warehouses.makePrimaryAria', { vars: { name } })}
              tint={primary}
              disabled={busy || w.is_default || !active}
              onPress={() => onSetDefault(w)}
              testID={`pickup-primary-${w.id}`}
            />
            <IconAction
              icon="edit"
              label={t('partners.warehouses.editAria', { vars: { name } })}
              tint={color}
              disabled={busy}
              onPress={() => onEdit(w)}
              testID={`pickup-edit-${w.id}`}
            />
            <IconAction
              icon="delete-outline"
              label={t('partners.warehouses.deleteAria', { vars: { name } })}
              tint={danger}
              disabled={busy}
              onPress={() => onDelete(w)}
              testID={`pickup-delete-${w.id}`}
            />
          </XStack>
        </XStack>
      </YStack>
    </YStack>
  );
}
