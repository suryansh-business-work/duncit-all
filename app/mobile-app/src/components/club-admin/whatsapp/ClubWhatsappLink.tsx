import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/** The club's WhatsApp settings, one tap from its pods — the "WhatsApp" button in the Partners club pods header. */
export function ClubWhatsappLink({ clubId }: Readonly<{ clubId: string }>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <DuncitButton
      testID="club-pods-whatsapp"
      label={t('directory.clubs.tabWhatsapp')}
      variant="soft"
      tone="neutral"
      size="lg"
      fullWidth
      icon={<MaterialCommunityIcons name="whatsapp" size={20} color={ink} />}
      onPress={() => navigation.navigate('ClubWhatsapp', { clubId })}
    />
  );
}
