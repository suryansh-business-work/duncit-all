import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DeskActionsSheet, type DeskAction } from '@/components/brand-studio/DeskActionsSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { ConnectionAction, PartnerIntegration } from '@/hooks/useBrandIntegrations';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { IntegrationChips, IntegrationResult } from './IntegrationStatus';

interface Props {
  connection: PartnerIntegration;
  /** What is running on this connection right now, if anything. */
  busy: ConnectionAction | null;
  onEdit: () => void;
  onRecheck: () => Promise<void>;
  onDelete: () => Promise<void>;
}

type MenuKey = 'edit' | 'recheck' | 'delete';

/**
 * One saved account: its name and public half, the last check and the brands
 * using it; edit, test again and delete sit in the three-dot menu. One in use
 * cannot be deleted. RN twin of the Partner app's ConnectionRow.
 */
export function ConnectionCard({ connection, busy, onEdit, onRecheck, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { status, brands } = connection;
  const inUse = brands.length > 0;
  const testID = `connection-row-${connection.id}`;
  const items: readonly DeskAction<MenuKey>[] = [
    { key: 'edit', label: t('partners.integrations.edit'), icon: 'edit' },
    { key: 'recheck', label: t('partners.brandWizard.integration.recheck'), icon: 'sync' },
    {
      key: 'delete',
      label: t('partners.integrations.delete'),
      icon: 'delete-outline',
      destructive: true,
      disabled: inUse,
    },
  ];
  const actions: Readonly<Record<MenuKey, () => void>> = {
    edit: onEdit,
    recheck: () => fireAndForget(onRecheck()),
    delete: () => setConfirmOpen(true),
  };

  return (
    <SurfaceCard testID={testID} gap={10}>
      <XStack alignItems="flex-start" gap={8}>
        <YStack flex={1} gap={2}>
          <Text fontSize={15} fontWeight="700" color="$color">
            {connection.label}
          </Text>
          <Text fontSize={13} color="$muted">
            {status.identifier}
          </Text>
        </YStack>
        <XStack
          testID={`${testID}-menu`}
          role="button"
          aria-label={`${t('partners.integrations.actions')}, ${connection.label}`}
          aria-busy={busy !== null}
          aria-disabled={busy !== null}
          tabIndex={0}
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          opacity={busy === null ? 1 : 0.5}
          pressStyle={PRESS_STYLE.control}
          onPress={busy === null ? () => setMenuOpen(true) : undefined}
        >
          <MaterialIcons name="more-vert" size={20} color={color} />
        </XStack>
      </XStack>
      <IntegrationChips status={status} />
      {!status.connected && status.message ? <IntegrationResult status={status} /> : null}
      <Text fontSize={13} color="$muted" testID={`${testID}-brands`}>
        {inUse
          ? t('partners.integrations.usedBy', {
              vars: { brands: brands.map((b) => b.brand_name).join(', ') },
            })
          : t('partners.integrations.unused')}
      </Text>
      {menuOpen ? (
        <DeskActionsSheet
          testID={testID}
          title={connection.label}
          items={items}
          hint={inUse ? t('partners.integrations.deleteInUse') : undefined}
          onPick={(key) => {
            setMenuOpen(false);
            actions[key]();
          }}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        title={t('partners.integrations.deleteTitle', { vars: { name: connection.label } })}
        message={t('partners.integrations.deleteBody')}
        confirmLabel={t('partners.integrations.delete')}
        destructive
        busy={busy === 'delete'}
        testID={`${testID}-confirm`}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => fireAndForget(onDelete().finally(() => setConfirmOpen(false)))}
      />
    </SurfaceCard>
  );
}
