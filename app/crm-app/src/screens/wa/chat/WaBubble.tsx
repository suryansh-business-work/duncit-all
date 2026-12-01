import { memo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { waMessageStatusView } from '@duncit/utils';

import type { IconName } from '@/components/mobile/EmptyState';
import { ToneChip } from '@/components/ToneChip';
import { RADII } from '@/constants/design';
import type { WaMessage } from '@/features/wa/types';
import { waWhen } from '@/features/wa/when';
import { WA_TONE_COLOR } from '@/features/whatsapp-generator/format';
import { useTranslation } from '@/hooks/useTranslation';
import { WaBubbleMedia } from './WaBubbleMedia';

/** The tick of a sent message; the word beside it says the same. */
const STATUS_ICONS: Readonly<Record<string, IconName>> = {
  SENDING: 'schedule',
  SENT: 'done',
  DELIVERED: 'done-all',
  READ: 'done-all',
  FAILED: 'error-outline',
};

function Status({ status }: Readonly<{ status: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const view = waMessageStatusView(status);
  return (
    <XStack alignItems="center" gap="$1">
      <MaterialIcons
        name={STATUS_ICONS[status] ?? 'done'}
        size={14}
        color={theme[WA_TONE_COLOR[view.tone]]?.val}
        accessibilityElementsHidden
      />
      <Text color="$muted" fontSize="$1">
        {t(view.labelKey)}
      </Text>
    </XStack>
  );
}

interface Props {
  message: WaMessage;
  name: string;
  /** Which of several accounts it is on, in words; null while there is one. */
  account: string | null;
}

/** One message: its text and file, when, and how far a sent one got. */
function WaBubbleImpl({ message, name, account }: Readonly<Props>) {
  const { t } = useTranslation();
  const sent = message.direction === 'OUT';
  return (
    <YStack
      aria-label={
        sent ? t('crmWaGen.chat.fromUs') : t('crmWaGen.chat.fromThem', { vars: { name } })
      }
      alignSelf={sent ? 'flex-end' : 'flex-start'}
      maxWidth="88%"
      minWidth="40%"
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={RADII.lg}
      backgroundColor={sent ? '$soft' : '$surface'}
      paddingHorizontal="$3"
      paddingVertical="$2"
      gap="$1.5"
      testID={`wa-message-${message.id}`}
    >
      {message.group_name ? (
        <Text fontSize="$2" fontWeight="700">
          {message.group_name}
        </Text>
      ) : null}
      <WaBubbleMedia message={message} name={name} />
      {message.text ? <Text selectable>{message.text}</Text> : null}
      <XStack gap="$2" flexWrap="wrap" alignItems="center">
        <Text color="$muted" fontSize="$1">
          {waWhen(t, message.sent_at)}
        </Text>
        {sent ? <Status status={message.status} /> : null}
        {sent && message.sent_by_name ? (
          <Text color="$muted" fontSize="$1">
            {t('crmWaGen.chat.sentBy', { vars: { name: message.sent_by_name } })}
          </Text>
        ) : null}
        {account ? (
          <Text color="$muted" fontSize="$1">
            {t('crmWaGen.accounts.via', { vars: { account } })}
          </Text>
        ) : null}
        {message.broadcast_id ? <ToneChip label={t('crmWaGen.chat.bulk')} tone="default" /> : null}
      </XStack>
      {message.error ? (
        <Text color="$danger" fontSize="$2">
          {message.error}
        </Text>
      ) : null}
    </YStack>
  );
}

export const WaBubble = memo(WaBubbleImpl);
