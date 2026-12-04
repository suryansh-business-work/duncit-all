import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { Controller, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { INTEGRATION_LINKS, type ConnectionFormValues } from '@duncit/forms/schemas';

import { AppSwitch } from '@/components/AppSwitch';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  control: Control<ConnectionFormValues>;
  /** The sandbox's own inputs (address, API user), shown only while the switch is on. */
  children: ReactNode;
}

/**
 * ShipRocket's sandbox switch. On, every order for a brand using this
 * connection is booked on ShipRocket's sandbox — a test, with no courier and
 * no charge — so the form says so plainly before the partner saves it. RN twin
 * of the Partner app's SandboxField.
 */
export function SandboxSection({ control, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('partners.brandWizard.integration.sandboxLabel');
  return (
    <Controller
      control={control}
      name="sandbox"
      render={({ field }) => (
        <YStack gap={10}>
          <XStack alignItems="center" justifyContent="space-between" gap={12}>
            <Text flex={1} fontSize={14} fontWeight="600" color="$color">
              {label}
            </Text>
            <AppSwitch
              value={field.value}
              onValueChange={field.onChange}
              accessibilityLabel={label}
              accessibilityHint={t('partners.brandWizard.integration.sandboxHint')}
              testID="integration-shiprocket-sandbox"
            />
          </XStack>
          <Text fontSize={12} color="$muted">
            {t('partners.brandWizard.integration.sandboxHint')}
          </Text>
          <DuncitButton
            label={t('partners.brandWizard.integration.sandboxOpen')}
            accessibilityLabel={`${t('partners.brandWizard.integration.sandboxOpen')} (${t('partners.brandWizard.integration.opensInNewTab')})`}
            variant="ghost"
            size="sm"
            testID="integration-shiprocket-sandbox-open"
            onPress={() => fireAndForget(Linking.openURL(INTEGRATION_LINKS.SHIPROCKET.sandbox))}
          />
          {field.value ? (
            <YStack gap={12} testID="integration-shiprocket-sandbox-section">
              <Text role="heading" fontSize={14} fontWeight="700" color="$color">
                {t('partners.brandWizard.integration.sandboxSection')}
              </Text>
              <Text fontSize={13} color="$color" testID="integration-shiprocket-sandbox-info">
                {t('partners.brandWizard.integration.sandboxInfo')}
              </Text>
              {children}
              <Text
                role="alert"
                fontSize={13}
                color="$warning"
                testID="integration-shiprocket-sandbox-warning"
              >
                {t('partners.brandWizard.integration.sandboxOnWarning')}
              </Text>
            </YStack>
          ) : null}
        </YStack>
      )}
    />
  );
}
