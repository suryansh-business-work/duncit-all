import { useState } from 'react';
import { Image, Linking } from 'react-native';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { RADII } from '@/constants/design';
import { TwoFactorCodeForm } from '@/forms/two-factor-setup';
import type { CrmAppStartTwoFactorSetupDocument } from '@/graphql/profile';
import { useTranslation } from '@/hooks/useTranslation';
import { copyText } from '@/services/clipboard';

export type TwoFactorSetup = ResultOf<
  typeof CrmAppStartTwoFactorSetupDocument
>['startTwoFactorSetup'];

interface Props {
  setup: TwoFactorSetup;
  onEnable: (code: string) => Promise<void>;
}

const SCOPE = 'crm-app/TwoFactorScanStep';
const QR_SIZE = 200;

/**
 * Add the account to an authenticator app, then prove it with the first code
 * it shows. The QR code is for an authenticator on another phone; one on this
 * phone opens from the button, or takes the key.
 */
export function TwoFactorScanStep({ setup, onEnable }: Readonly<Props>) {
  const { t } = useTranslation();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const openAuthenticator = async () => {
    setNote(null);
    try {
      await Linking.openURL(setup.otpauth_url);
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'openAuthenticator', { error });
      setNote({ ok: false, text: t('crmApp.profile.noAuthenticator') });
    }
  };
  const copyKey = async () => {
    const copied = await copyText(setup.secret);
    const text = copied ? t('shell.twoFactor.copied') : t('shell.twoFactor.copyFailed');
    setNote({ ok: copied, text });
  };

  return (
    <YStack gap="$3">
      <Text color="$muted">{t('shell.twoFactor.scanHint')}</Text>
      {/* White in dark mode too, or a camera cannot read the code. */}
      <YStack alignSelf="center" padding="$2" borderRadius={RADII.md} backgroundColor="$onPrimary">
        <Image
          source={{ uri: setup.qr_code_data_url }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('shell.twoFactor.qrAlt')}
          style={{ width: QR_SIZE, height: QR_SIZE }}
          testID="two-factor-qr"
        />
      </YStack>
      <DuncitButton
        label={t('crmApp.profile.openAuthenticator')}
        onPress={() => fireAndForget(openAuthenticator(), logs.crmApp, SCOPE, 'open')}
        variant="outline"
        fullWidth
        testID="two-factor-open-app"
      />
      <YStack gap="$1">
        <Text color="$muted" fontSize="$2">
          {t('shell.twoFactor.manualKey')}
        </Text>
        <Text selectable fontWeight="600" testID="two-factor-secret">
          {setup.secret}
        </Text>
        <XStack gap="$3" alignItems="center" flexWrap="wrap">
          <DuncitButton
            label={t('crmApp.profile.copyKey')}
            onPress={() => fireAndForget(copyKey(), logs.crmApp, SCOPE, 'copyKey')}
            variant="ghost"
            size="sm"
            testID="two-factor-copy-key"
          />
          {note ? (
            <Text
              role="status"
              aria-live="polite"
              flexShrink={1}
              color={note.ok ? '$muted' : '$danger'}
              testID="two-factor-note"
            >
              {note.text}
            </Text>
          ) : null}
        </XStack>
      </YStack>
      <TwoFactorCodeForm
        allowRecovery={false}
        submitLabel={t('shell.twoFactor.turnOn')}
        onSubmit={onEnable}
        testID="two-factor-enable"
      />
    </YStack>
  );
}
