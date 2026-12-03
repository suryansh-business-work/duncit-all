import { useState } from 'react';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  courierWebhookUrl,
  integrationGuide,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { config } from '@/constants/config';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  provider: IntegrationProvider;
  /** Open by default until the provider is connected. */
  defaultExpanded: boolean;
}

/**
 * "How to connect": numbered steps, the vendor pages to open, and (ShipRocket)
 * the webhook URL to paste. RN twin of the Partner app's IntegrationGuide.
 */
export function IntegrationGuide({ provider, defaultExpanded }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted, primary, onPrimary } = useThemeColors();
  const [open, setOpen] = useState(defaultExpanded);
  const [copied, setCopied] = useState<{ ok: boolean; text: string } | null>(null);
  const guide = integrationGuide(t, provider);
  const id = `integration-guide-${provider.toLowerCase()}`;
  const newTab = t('partners.brandWizard.integration.opensInNewTab');
  const webhookUrl = provider === 'SHIPROCKET' ? courierWebhookUrl(config.apiUrl) : null;

  const copy = async (url: string) => {
    try {
      await Clipboard.setStringAsync(url);
      setCopied({ ok: true, text: t('partners.brandWizard.integration.copied') });
    } catch (err) {
      setCopied({ ok: false, text: toErrorMessage(err, t('mweb.brandOrders.actionFailed')) });
    }
  };

  return (
    <YStack
      gap={10}
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius="$4"
      padding={12}
      testID={id}
    >
      <XStack
        role="button"
        aria-expanded={open}
        aria-label={t('partners.brandWizard.integration.guideTitle')}
        tabIndex={0}
        onPress={() => setOpen((value) => !value)}
        pressStyle={PRESS_STYLE.row}
        alignItems="center"
        justifyContent="space-between"
        testID={`${id}-toggle`}
      >
        <Text fontSize={14} fontWeight="600" color="$color">
          {t('partners.brandWizard.integration.guideTitle')}
        </Text>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={20} color={muted} />
      </XStack>
      {open ? (
        <YStack gap={10} testID={`${id}-body`}>
          {guide.steps.map((step, index) => (
            <Text key={step} fontSize={13} color="$color">
              {index + 1}. {step}
            </Text>
          ))}
          {webhookUrl ? (
            <YStack gap={4}>
              <Text fontSize={12} color="$muted">
                {t('partners.brandWizard.integration.webhookUrl')}
              </Text>
              <XStack alignItems="center" gap={8}>
                <Text flex={1} fontSize={13} color="$color" testID={`${id}-webhook`}>
                  {webhookUrl}
                </Text>
                <DuncitButton
                  label={t('partners.brandWizard.integration.copy')}
                  variant="ghost"
                  size="sm"
                  icon={<MaterialIcons name="content-copy" size={16} color={primary} />}
                  testID={`${id}-copy`}
                  onPress={() => fireAndForget(copy(webhookUrl))}
                />
              </XStack>
              {copied ? (
                <Text
                  role={copied.ok ? 'status' : 'alert'}
                  fontSize={12}
                  color={copied.ok ? '$success' : '$danger'}
                >
                  {copied.text}
                </Text>
              ) : null}
            </YStack>
          ) : null}
          <XStack gap={8} flexWrap="wrap">
            {guide.links.map((link) => (
              <DuncitButton
                key={link.key}
                label={link.label}
                accessibilityLabel={`${link.label} (${newTab})`}
                variant={link.key === 'openApi' ? 'solid' : 'outline'}
                size="sm"
                icon={
                  <MaterialIcons
                    name="open-in-new"
                    size={16}
                    color={link.key === 'openApi' ? onPrimary : primary}
                  />
                }
                testID={`${id}-${link.key}`}
                onPress={() => fireAndForget(Linking.openURL(link.href))}
              />
            ))}
          </XStack>
        </YStack>
      ) : null}
    </YStack>
  );
}
