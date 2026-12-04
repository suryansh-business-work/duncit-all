import { Label, Text, XStack, YStack } from 'tamagui';
import { CRM_CALL_PROVIDER_LABEL_KEYS, type CrmCallProvider } from '@duncit/utils';

import { SelectChip } from '@/components/mobile/SelectChip';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** Carriers that can place calls now. */
  configured: readonly CrmCallProvider[];
  /** The carrier the call will go through; null when the server names none (older servers). */
  value: CrmCallProvider | null;
  onChange: (provider: CrmCallProvider) => void;
  testID: string;
}

/**
 * Call through: a choice of carrier when two or more can place calls (the
 * portal's carrier picker), otherwise just the carrier's name — nothing when
 * the server names none.
 */
export function CarrierPicker({ configured, value, onChange, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('crm.call.providerLabel');
  if (configured.length < 2) {
    if (!value) return null;
    return (
      <YStack testID={testID}>
        <Text color="$muted" fontSize="$2" fontWeight="700">
          {label}
        </Text>
        <Text fontWeight="700">{t(CRM_CALL_PROVIDER_LABEL_KEYS[value])}</Text>
      </YStack>
    );
  }
  return (
    <YStack gap="$2">
      <Label fontWeight="600">{label}</Label>
      <XStack flexWrap="wrap" gap="$2" role="radiogroup" aria-label={label} testID={testID}>
        {configured.map((provider) => (
          <SelectChip
            key={provider}
            label={t(CRM_CALL_PROVIDER_LABEL_KEYS[provider])}
            selected={provider === value}
            onPress={() => onChange(provider)}
            testID={`${testID}-${provider}`}
          />
        ))}
      </XStack>
    </YStack>
  );
}
