import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack } from 'tamagui';
import {
  brandAccountsReady,
  integrationTitle,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import { ConnectionSheet } from '@/components/brand-integrations/ConnectionSheet';
import type { DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { DuncitButton } from '@/components/DuncitButton';
import { BrandShippingMode, EcommBrandStatus } from '@/generated/graphql/graphql';
import {
  DisconnectBrandIntegrationDocument,
  UseBrandIntegrationDocument,
} from '@/graphql/brand-wizard';
import { PROVIDER_ENUM, useBrandIntegrations } from '@/hooks/useBrandIntegrations';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { IntegrationPicker } from './IntegrationPicker';
import { WizardNote } from './WizardNote';

interface Props {
  brand: WizardBrand;
  say: (notice: DeskNoticeValue | null) => void;
  onChanged: () => void;
}

const ACCOUNTS = [
  { provider: 'SHIPROCKET', field: 'shiprocket' },
  { provider: 'RAZORPAY', field: 'razorpay' },
] as const;

/** Where the brand stands on going live: the reason this step exists. */
function LiveNote({ brand, ready }: Readonly<{ brand: WizardBrand; ready: boolean }>) {
  const { t } = useTranslation();
  let tone: 'info' | 'success' | 'warning' = 'info';
  let key = 'partners.brandWizard.integration.bothRequired';
  if (brand.live && brand.integration_waived && !ready) {
    key = 'partners.brandWizard.integration.statusWaived';
  } else if (brand.live) {
    tone = 'success';
    key = 'partners.brandWizard.integration.statusLive';
  } else if (ready) {
    key = 'partners.brandWizard.integration.statusAwaitingApproval';
  } else if (brand.status === EcommBrandStatus.Approved) {
    tone = 'warning';
    key = 'partners.brandWizard.integration.statusPending';
  }
  return <WizardNote tone={tone} text={t(key)} testID="brand-integration-live" />;
}

/**
 * The last step: the ShipRocket account that ships the brand's parcels and the
 * Razorpay account it is paid through, each picked from the partner's saved
 * accounts. Never locked: it is owed for going live, not for the review. Web
 * twin: IntegrationStep.
 */
export function IntegrationStep({ brand, say, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useBrandIntegrations();
  const [adding, setAdding] = useState<IntegrationProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const { integrations } = brand;

  const change = async (write: () => Promise<unknown>, done: string) => {
    setBusy(true);
    say(null);
    try {
      await write();
      say({ tone: 'success', text: done });
      onChanged();
    } catch (error) {
      say({ tone: 'error', text: toErrorMessage(error, t('mweb.brandOrders.actionFailed')) });
    } finally {
      setBusy(false);
    }
  };
  const pick = (provider: IntegrationProvider, integration_id: string) =>
    change(
      () =>
        graphqlRequest(
          UseBrandIntegrationDocument,
          { id: brand.id, provider: PROVIDER_ENUM[provider], integration_id },
          { auth: true },
        ),
      t('partners.integrations.picked', { vars: { provider: integrationTitle(t, provider) } }),
    );
  const disconnect = (provider: IntegrationProvider) =>
    change(
      () =>
        graphqlRequest(
          DisconnectBrandIntegrationDocument,
          { id: brand.id, provider: PROVIDER_ENUM[provider] },
          { auth: true },
        ),
      t('partners.brandWizard.integration.disconnected'),
    );
  // Until the accounts have loaded a picker never reads "none saved".
  const saved = desk.isLoading || desk.error ? null : desk.connections;

  return (
    <>
      <Text fontSize={13} color="$muted">
        {t('partners.brandWizard.integration.intro')}
      </Text>
      <LiveNote
        brand={brand}
        ready={brandAccountsReady(brand.shipping_mode, integrations ?? undefined)}
      />
      {brand.shipping_mode === BrandShippingMode.DuncitCourier ? (
        <WizardNote
          tone="warning"
          text={t('partners.brandWizard.integration.legacyCourier')}
          testID="brand-shipping-legacy-courier"
        />
      ) : null}
      {desk.error ? (
        <WizardNote tone="error" text={desk.error} testID="brand-integration-load-error">
          <DuncitButton
            label={t('shell.common.retry')}
            variant="outline"
            size="sm"
            testID="brand-integration-retry"
            onPress={desk.reload}
          />
        </WizardNote>
      ) : null}
      {integrations
        ? ACCOUNTS.map(({ provider, field }) => (
            <IntegrationPicker
              key={provider}
              provider={provider}
              status={integrations[field]}
              connections={saved && saved.filter((c) => c.provider === PROVIDER_ENUM[provider])}
              busy={busy}
              onPick={(id) => pick(provider, id)}
              onDisconnect={() => disconnect(provider)}
              onAdd={() => setAdding(provider)}
            />
          ))
        : null}
      <XStack justifyContent="center">
        <DuncitButton
          label={t('partners.integrations.manage')}
          variant="ghost"
          size="sm"
          testID="brand-integration-manage"
          onPress={() => navigation.navigate('BrandIntegrations')}
        />
      </XStack>
      {adding ? (
        <ConnectionSheet
          provider={adding}
          connection={null}
          saving={desk.saving}
          onSave={(values) =>
            desk.save(adding, null, values, (account) => {
              // An account that passed its check is picked straight away.
              if (account.status.connected) fireAndForget(pick(adding, account.id));
            })
          }
          onClose={() => setAdding(null)}
        />
      ) : null}
    </>
  );
}
