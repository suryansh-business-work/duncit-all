import { useState } from 'react';
import { Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { podOrderingQuick, type OrderingList } from '@duncit/utils';

import { PodOrderingSheet } from '@/components/pod-ordering/PodOrderingSheet';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

interface Props {
  list: OrderingList;
}

/** The ⓘ beside a list's title: why it starts the way it does. mWeb twin: PodOrderingInfo. */
export function PodOrderingInfo({ list }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [open, setOpen] = useState(false);
  const quick = podOrderingQuick(t, list);

  const seeAll = () => {
    setOpen(false);
    navigation.navigate('PodOrdering');
  };

  return (
    <>
      <Pressable
        testID="pod-ordering-info"
        role="button"
        aria-label={quick.title}
        // 20 drawn, 44 touchable: the title row stays its own height.
        hitSlop={12}
        onPress={() => setOpen(true)}
      >
        <MaterialIcons name="info-outline" size={20} color={accent} />
      </Pressable>
      <PodOrderingSheet
        quick={quick}
        open={open}
        onClose={() => setOpen(false)}
        onSeeAll={seeAll}
      />
    </>
  );
}
