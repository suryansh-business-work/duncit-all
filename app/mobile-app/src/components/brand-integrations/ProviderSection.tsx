import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  integrationIntro,
  integrationTitle,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import type { ConnectionAction, PartnerIntegration } from '@/hooks/useBrandIntegrations';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { ConnectionCard } from './ConnectionCard';

interface Props {
  provider: IntegrationProvider;
  connections: PartnerIntegration[];
  busy: { id: string; action: ConnectionAction } | null;
  onAdd: () => void;
  onEdit: (connection: PartnerIntegration) => void;
  onRecheck: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

/**
 * One provider's saved accounts and the way to add another. RN twin of the
 * Partner app's ProviderConnections.
 */
export function ProviderSection({
  provider,
  connections,
  busy,
  onAdd,
  onEdit,
  onRecheck,
  onDelete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const title = integrationTitle(t, provider);
  const key = provider.toLowerCase();
  return (
    <YStack gap={12} testID={`integrations-${key}`}>
      <XStack alignItems="center" justifyContent="space-between" gap={12}>
        <YStack flex={1} gap={2}>
          <Text role="heading" fontSize={17} fontWeight="700" color="$color">
            {title}
          </Text>
          <Text fontSize={13} color="$muted">
            {integrationIntro(t, provider)}
          </Text>
        </YStack>
        <DuncitButton
          label={t('partners.integrations.add')}
          size="sm"
          icon={<MaterialIcons name="add" size={16} color={onPrimary} />}
          testID={`integrations-add-${key}`}
          onPress={onAdd}
        />
      </XStack>
      {connections.length === 0 ? (
        <Text fontSize={13} color="$muted" testID={`integrations-${key}-empty`}>
          {t('partners.integrations.empty', { vars: { provider: title } })}
        </Text>
      ) : null}
      {connections.map((connection) => (
        <ConnectionCard
          key={connection.id}
          connection={connection}
          busy={busy?.id === connection.id ? busy.action : null}
          onEdit={() => onEdit(connection)}
          onRecheck={() => onRecheck(connection.id)}
          onDelete={() => onDelete(connection.id)}
        />
      ))}
    </YStack>
  );
}
