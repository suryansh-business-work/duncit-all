import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { mwebPodKindLabels } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { PodKindSheet, type PodKind } from './PodKindSheet';

/**
 * The Club Admin's New Pod button — the twin of mWeb's `CreatePodLauncher`
 * (rule 27). With the `auto_pods` flag on it asks Normal Pod or Auto Pod first;
 * with it off there is only one answer, so the ordinary editor opens at once.
 */
export function NewPodLauncher({ clubId }: Readonly<{ clubId: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const autoPodsEnabled = useFeatureFlag('auto_pods');
  const [choosing, setChoosing] = useState(false);
  const labels = useMemo(() => mwebPodKindLabels(t), [t]);

  const pick = (kind: PodKind) => {
    setChoosing(false);
    navigation.navigate(kind === 'AUTO' ? 'ClubAutoPodEditor' : 'ClubPodEditor', { clubId });
  };

  return (
    <>
      <DuncitButton
        testID="club-pods-new"
        label={labels.newPodCta}
        onPress={() => (autoPodsEnabled ? setChoosing(true) : pick('NORMAL'))}
      />
      <PodKindSheet
        open={choosing}
        labels={labels}
        onClose={() => setChoosing(false)}
        onPick={pick}
      />
    </>
  );
}
