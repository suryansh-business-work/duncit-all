import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  /** Show the resolve (open) / reopen (closed-within-window) toggle. */
  showToggle: boolean;
  closed: boolean;
  onToggle: () => void;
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
      pressStyle={PRESS_STYLE.surface}
      testID={testID}
      role="button"
      tabIndex={0}
      hitSlop={8}
      aria-label={label}
      onPress={onPress}
      padding={spacing.sm}
    >
      <MaterialIcons name={icon} size={20} color={color} />
    </XStack>
  );
}

/** Chat header actions: resolve/reopen toggle + .txt / .docx download + email. */
export function ChatHeaderActions({
  showToggle,
  closed,
  onToggle,
  onDownloadTxt,
  onDownloadDocx,
  onEmail,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  return (
    <XStack gap={spacing.sm} alignItems="center">
      {showToggle ? (
        <IconButton
          testID="chat-action-toggle"
          label={closed ? 'Re-open chat' : 'Mark resolved'}
          icon={closed ? 'replay' : 'check-circle'}
          color={ink}
          onPress={onToggle}
        />
      ) : null}
      <IconButton
        testID="chat-action-download"
        label={t('mweb.common.downloadTranscript')}
        icon="file-download"
        color={ink}
        onPress={onDownloadTxt}
      />
      <IconButton
        testID="chat-action-download-docx"
        label={t('mweb.common.downloadWordTranscript')}
        icon="description"
        color={ink}
        onPress={onDownloadDocx}
      />
      <IconButton
        testID="chat-action-email"
        label={t('mweb.common.emailTranscript')}
        icon="email"
        color={ink}
        onPress={onEmail}
      />
    </XStack>
  );
}
