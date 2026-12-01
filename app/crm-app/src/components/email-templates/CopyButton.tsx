import { useEffect, useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { useTranslation } from '@/hooks/useTranslation';
import { copyText } from '@/services/clipboard';

/** How long the tick and "Copied" stay, as the portal's. */
export const COPIED_MS = 1500;

interface Props {
  /** What is put on the clipboard. */
  text: string;
  /** What the button copies, for screen readers. */
  label: string;
  /** Compact: inside a chip. */
  size?: 'chip' | 'button';
  /** On a filled chip. */
  onPrimary?: boolean;
  testID: string;
}

/** Copies a placeholder or an address; the icon becomes a tick and says "Copied!" for a moment. */
export function CopyButton({
  text,
  label,
  size = 'button',
  onPrimary = false,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    if (!(await copyText(text))) return;
    if (timer.current) clearTimeout(timer.current);
    setCopied(true);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const chip = size === 'chip';
  const ink = onPrimary ? theme.onPrimary?.val : theme.color?.val;
  return (
    <YStack
      role="button"
      aria-label={copied ? t('crm.emailTemplates.copied') : label}
      aria-live="polite"
      onPress={() => fireAndForget(copy(), logs.crmApp, 'crm-app/CopyButton', 'copy')}
      hitSlop={chip ? 14 : 0}
      width={chip ? undefined : 44}
      height={chip ? undefined : 44}
      alignItems="center"
      justifyContent="center"
      testID={testID}
    >
      <MaterialIcons
        name={copied ? 'check' : 'content-copy'}
        size={chip ? 16 : 22}
        color={copied && !onPrimary ? theme.success?.val : ink}
      />
    </YStack>
  );
}
