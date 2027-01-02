import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { IntegrationProvider } from '@duncit/forms/schemas';

import { ConnectionSheet } from '@/components/brand-integrations/ConnectionSheet';
import { ProviderSection } from '@/components/brand-integrations/ProviderSection';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useBrandIntegrations, type PartnerIntegration } from '@/hooks/useBrandIntegrations';
import { useTranslation } from '@/hooks/useTranslation';

const PROVIDERS: readonly IntegrationProvider[] = ['RAZORPAY', 'SHIPROCKET'];

/** What the sheet has open: nothing, or one provider's new or saved connection. */
type Editing = { provider: IntegrationProvider; connection: PartnerIntegration | null } | null;

/**
 * Brand Studio → Integrations (/products/integrations): the Razorpay and
 * ShipRocket accounts the partner saves once and picks for each brand. Saving
 * or re-checking one here reaches every brand that uses it. Partner app twin:
 * /ecomm-brand/integrations.
 */
export function BrandIntegrationsScreen() {
  const { t } = useTranslation();
  const desk = useBrandIntegrations();
  const [editing, setEditing] = useState<Editing>(null);
  // Both providers always show (each says when it has none), so "empty" only
  // means nothing has loaded yet — the spinner, or the failure with Retry.
  const blank = desk.connections.length === 0 && (desk.isLoading || desk.error !== null);
  return (
    <StackScreen title={t('partners.integrations.title')} testID="brand-integrations-screen">
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <YStack gap={20}>
          <Text fontSize={13} color="$muted">
            {t('partners.integrations.intro')}
          </Text>
          <DeskNotice notice={desk.notice} testID="brand-integrations-notice" />
          <DeskBody
            isLoading={desk.isLoading}
            error={desk.error}
            isEmpty={blank}
            emptyTitle={t('partners.integrations.loading')}
            emptyIcon="link"
            onRetry={desk.reload}
            testID="brand-integrations"
          >
            {PROVIDERS.map((provider) => (
              <ProviderSection
                key={provider}
                provider={provider}
                connections={desk.connections.filter((c) => c.provider === provider)}
                busy={desk.busy}
                onAdd={() => {
                  desk.clearNotice();
                  setEditing({ provider, connection: null });
                }}
                onEdit={(connection) => {
                  desk.clearNotice();
                  setEditing({ provider, connection });
                }}
                onRecheck={desk.recheck}
                onDelete={desk.remove}
              />
            ))}
          </DeskBody>
        </YStack>
      </RefreshScrollView>
      {editing ? (
        <ConnectionSheet
          provider={editing.provider}
          connection={editing.connection}
          saving={desk.saving}
          onSave={(values) => desk.save(editing.provider, editing.connection?.id ?? null, values)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </StackScreen>
  );
}
