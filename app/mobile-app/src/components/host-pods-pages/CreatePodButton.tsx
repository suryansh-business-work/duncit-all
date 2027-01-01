import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/** Create a Pod, full width: the primary action on top, or quietly (outline) under a list. */
export function CreatePodButton({ testID, quiet }: Readonly<{ testID: string; quiet: boolean }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { color: ink, onPrimary } = useThemeColors();
  return (
    <DuncitButton
      label={t('mweb.hostManage.createAPod')}
      variant={quiet ? 'outline' : 'solid'}
      icon={<MaterialIcons name="add" size={20} color={quiet ? ink : onPrimary} />}
      onPress={() => navigation.navigate('CreatePod')}
      testID={testID}
      fullWidth
    />
  );
}
