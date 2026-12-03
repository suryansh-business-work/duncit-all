import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { ConnectionAction, PartnerIntegration } from '@/hooks/useBrandIntegrations';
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

/**
 * One saved account: its name and public half, the last check, the brands
 * using it, and what can be done with it. One in use cannot be deleted. RN twin
 * of the Partner app's ConnectionRow.
 */
export function ConnectionCard({ connection, busy, onEdit, onRecheck, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { status, brands } = connection;
  const inUse = brands.length > 0;
  const testID = `connection-row-${connection.id}`;

  return (
    <SurfaceCard testID={testID} gap={10}>
      <YStack gap={2}>
        <Text fontSize={15} fontWeight="700" color="$color">
          {connection.label}
        </Text>
        <Text fontSize={13} color="$muted">
          {status.identifier}
        </Text>
      </YStack>
      <IntegrationChips status={status} />
      {!status.connected && status.message ? <IntegrationResult status={status} /> : null}
      <Text fontSize={13} color="$muted" testID={`${testID}-brands`}>
        {inUse
          ? t('partners.integrations.usedBy', {
              vars: { brands: brands.map((b) => b.brand_name).join(', ') },
            })
          : t('partners.integrations.unused')}
      </Text>
      <XStack gap={8} flexWrap="wrap">
        <DuncitButton
          label={t('partners.integrations.edit')}
          variant="outline"
          size="sm"
          disabled={busy !== null}
          testID={`${testID}-edit`}
          onPress={onEdit}
        />
        <DuncitButton
          label={t('partners.brandWizard.integration.recheck')}
          variant="outline"
          size="sm"
          loading={busy === 'recheck'}
          disabled={busy !== null}
          testID={`${testID}-recheck`}
          onPress={() => fireAndForget(onRecheck())}
        />
        <DuncitButton
          label={t('partners.integrations.delete')}
          variant="ghost"
          tone="danger"
          size="sm"
          disabled={busy !== null || inUse}
          testID={`${testID}-delete`}
          onPress={() => setConfirmOpen(true)}
        />
      </XStack>
      {inUse ? (
        <Text fontSize={12} color="$muted" testID={`${testID}-delete-hint`}>
          {t('partners.integrations.deleteInUse')}
        </Text>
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
