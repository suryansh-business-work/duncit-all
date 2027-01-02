import { MaterialIcons } from '@expo/vector-icons';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { SettingsRow, type SettingsIcon } from './SettingsRow';

/** One of your details, opening the editor. RN twin of mWeb's <AccountInfoRow/>. */
export function AccountInfoRow({
  icon,
  label,
  value,
  verified = false,
  onPress,
}: Readonly<{
  icon: SettingsIcon;
  label: string;
  value: string;
  verified?: boolean;
  onPress?: () => void;
}>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <SettingsRow
      testID={`account-info-row-${label}`}
      icon={icon}
      title={label}
      subtitle={value}
      onPress={onPress}
      noChevron={verified}
      right={
        verified ? (
          <MaterialIcons
            name="verified"
            size={18}
            color={muted}
            aria-label={t('mweb.account.verified')}
          />
        ) : null
      }
    />
  );
}
