import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  /** Show the resolve action (ticket is OPEN/PENDING). */
  canResolve: boolean;
  onResolve: () => void;
  onDownloadTxt: () => void;
  onDownloadDocx: () => void;
  onEmail: () => void;
}

interface IconButtonProps {
  testID: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  onPress: () => void;
}

function IconButton({ testID, label, icon, color, onPress }: Readonly<IconButtonProps>) {
  return (
    <XStack
      hitSlop={hitSlopFor(32)}
      pressStyle={PRESS_STYLE.surface}
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      onPress={onPress}
      padding={spacing.sm}
    >
      <MaterialIcons name={icon} size={20} color={color} />
    </XStack>
  );
}

/** Ticket header actions: resolve + .txt / .docx download + email (B7/B15). */
export function TicketHeaderActions({
  canResolve,
  onResolve,
  onDownloadTxt,
  onDownloadDocx,
  onEmail,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  return (
    <XStack gap={spacing.sm} alignItems="center">
      {canResolve ? (
        <IconButton
          testID="ticket-action-resolve"
          label={t('mweb.ticketDetails.markResolved')}
          icon="check-circle"
          color={ink}
          onPress={onResolve}
        />
      ) : null}
      <IconButton
        testID="ticket-action-download"
        label={t('mweb.common.downloadTranscript')}
        icon="file-download"
        color={ink}
        onPress={onDownloadTxt}
      />
      <IconButton
        testID="ticket-action-download-docx"
        label={t('mweb.common.downloadWordTranscript')}
        icon="description"
        color={ink}
        onPress={onDownloadDocx}
      />
      <IconButton
        testID="ticket-action-email"
        label={t('mweb.common.emailTranscript')}
        icon="email"
        color={ink}
        onPress={onEmail}
      />
    </XStack>
  );
}
