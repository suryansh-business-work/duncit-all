import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { copyText } from '@/services/clipboard';

/**
 * The recovery codes, shown the one time they exist in readable form: the
 * server keeps only their hashes, so this is the last chance to save them.
 */
export function RecoveryCodes({ codes }: Readonly<{ codes: readonly string[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [copied, setCopied] = useState<boolean | null>(null);
  const copyAll = async () => setCopied(await copyText(codes.join('\n')));
  return (
    <YStack gap="$3">
      <StatusBox tone="warning" message={t('shell.twoFactor.recoveryWarning')} />
      <XStack
        flexWrap="wrap"
        role="list"
        aria-label={t('shell.twoFactor.recoveryTitle')}
        backgroundColor="$soft"
        borderRadius={RADII.md}
        padding="$3"
        rowGap="$2"
        testID="two-factor-recovery-codes"
      >
        {codes.map((code) => (
          <Text
            key={code}
            role="listitem"
            width="50%"
            textAlign="center"
            fontWeight="600"
            selectable
          >
            {code}
          </Text>
        ))}
      </XStack>
      <XStack gap="$3" alignItems="center" flexWrap="wrap">
        <DuncitButton
          label={t('shell.twoFactor.copyCodes')}
          onPress={() => fireAndForget(copyAll(), logs.crmApp, 'crm-app/RecoveryCodes', 'copyAll')}
          variant="outline"
          size="sm"
          icon={
            <MaterialIcons name="content-copy" size={MOBILE.iconSm} color={theme.accentText?.val} />
          }
          testID="two-factor-recovery-copy"
        />
        <Text
          role="status"
          aria-live="polite"
          flexShrink={1}
          color={copied === false ? '$danger' : '$muted'}
          testID="two-factor-recovery-copied"
        >
          {copied === true ? t('shell.twoFactor.copied') : null}
          {copied === false ? t('shell.twoFactor.copyFailed') : null}
        </Text>
      </XStack>
    </YStack>
  );
}
