import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import {
  integrationIntro,
  integrationTitle,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import {
  IntegrationChips,
  IntegrationResult,
} from '@/components/brand-integrations/IntegrationStatus';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { SelectSheet } from '@/forms/components/SelectSheet';
import type { PartnerIntegration } from '@/hooks/useBrandIntegrations';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

type Accounts = NonNullable<WizardBrand['integrations']>;

interface Props {
  provider: IntegrationProvider;
  /** The brand's copy of the credential, as the server judged it. */
  status: Accounts['razorpay'];
  /** The partner's saved accounts for this provider; null while they load. */
  connections: PartnerIntegration[] | null;
  busy: boolean;
  onPick: (integrationId: string) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onAdd: () => void;
}

/**
 * Pick which saved account the brand ships or gets paid through; only one that
 * passed its check can be picked. Web twin: IntegrationPicker.
 */
export function IntegrationPicker({
  provider,
  status,
  connections,
  busy,
  onPick,
  onDisconnect,
  onAdd,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const title = integrationTitle(t, provider);
  const vars = { provider: title };
  const testID = `integration-picker-${provider.toLowerCase()}`;
  const picked = connections?.find(({ id }) => id === status.connection_id);

  return (
    <YStack
      gap={12}
      padding={14}
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={16}
      testID={testID}
    >
      <YStack gap={4}>
        <Text role="heading" fontSize={16} fontWeight="700" color="$color">
          {title}
        </Text>
        <Text fontSize={13} color="$muted">
          {integrationIntro(t, provider)}
        </Text>
      </YStack>
      <IntegrationChips status={status} />
      {status.configured && !status.connected ? <IntegrationResult status={status} /> : null}
      {connections?.length === 0 ? (
        <Text fontSize={13} color="$muted" testID={`${testID}-empty`}>
          {t('partners.integrations.noneYet', { vars })}
        </Text>
      ) : null}
      {connections && connections.length > 0 ? (
        <YStack gap={6}>
          <SelectSheet
            testID={`${testID}-select`}
            label={t('partners.integrations.pickLabel', { vars })}
            placeholder={t('partners.integrations.pickLabel', { vars })}
            value={status.connection_id ?? ''}
            display={picked?.label ?? ''}
            disabled={busy}
            options={connections.map((connection) => ({
              value: connection.id,
              label: connection.label,
              hint: connection.status.connected
                ? connection.status.identifier
                : t('partners.integrations.failedCheck'),
              disabled: !connection.status.connected,
            }))}
            onPick={(id) => fireAndForget(onPick(id))}
          />
          <Text fontSize={12} color="$muted">
            {t('partners.integrations.pickHint')}
          </Text>
        </YStack>
      ) : null}
      <XStack gap={8} flexWrap="wrap">
        <DuncitButton
          label={t('partners.integrations.add')}
          accessibilityLabel={`${t('partners.integrations.add')}, ${title}`}
          variant="outline"
          size="sm"
          disabled={busy}
          testID={`${testID}-add`}
          onPress={onAdd}
        />
        {status.configured ? (
          <DuncitButton
            label={t('partners.brandWizard.integration.disconnect')}
            accessibilityLabel={`${t('partners.brandWizard.integration.disconnect')}, ${title}`}
            variant="ghost"
            tone="danger"
            size="sm"
            disabled={busy}
            testID={`${testID}-disconnect`}
            onPress={() => setConfirming(true)}
          />
        ) : null}
      </XStack>
      <ConfirmDialog
        open={confirming}
        title={t('partners.brandWizard.integration.disconnectTitle', { vars })}
        message={t('partners.brandWizard.integration.disconnectBody')}
        confirmLabel={t('partners.brandWizard.integration.disconnect')}
        destructive
        busy={busy}
        testID={`${testID}-disconnect-confirm`}
        onConfirm={() => fireAndForget(onDisconnect().finally(() => setConfirming(false)))}
        onCancel={() => setConfirming(false)}
      />
    </YStack>
  );
}
