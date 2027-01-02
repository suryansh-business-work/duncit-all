import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { mwebPodKindLabels } from '@duncit/utils';

import { HeaderRoundButton } from '@/components/AppHeader/HeaderRoundButton';
import { EmptyState } from '@/components/EmptyState';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { trackPress } from '@/services/product-analytics';
import type { RootStackParamList } from '@/navigation/types';
import { PodKindSheet, type PodKind } from './PodKindSheet';

/**
 * The Club Admin's New Pod button — the twin of mWeb's `CreatePodLauncher`
 * (rule 27). With the `auto_pods` flag on it asks Normal Pod or Auto Pod first;
 * with it off there is only one answer, so the ordinary editor opens at once.
 * Given `emptyText`, it draws the list's empty card with the same door in it.
 */
export function NewPodLauncher({
  clubId,
  emptyText,
}: Readonly<{ clubId: string; emptyText?: string }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const autoPodsEnabled = useFeatureFlag('auto_pods');
  const [choosing, setChoosing] = useState(false);
  const labels = useMemo(() => mwebPodKindLabels(t), [t]);

  const pick = (kind: PodKind) => {
    setChoosing(false);
    navigation.navigate(kind === 'AUTO' ? 'ClubAutoPodEditor' : 'ClubPodEditor', { clubId });
  };

  const start = () => (autoPodsEnabled ? setChoosing(true) : pick('NORMAL'));

  // The round button is not a DuncitButton, so it names its own analytics click.
  const startFromHeader = () => {
    trackPress({ id: 'club-pods-new', name: labels.newPodCta, type: 'button' });
    start();
  };

  return (
    <>
      {emptyText ? (
        <EmptyState
          testID="club-pods-empty"
          icon="event-note"
          title={emptyText}
          actionLabel={labels.newPodCta}
          onAction={start}
          actionTestID="club-pods-empty-action"
        />
      ) : (
        <HeaderRoundButton
          testID="club-pods-new"
          label={labels.newPodCta}
          onPress={startFromHeader}
          solid
        >
          <MaterialIcons name="add" size={22} color={onPrimary} />
        </HeaderRoundButton>
      )}
      <PodKindSheet
        open={choosing}
        labels={labels}
        onClose={() => setChoosing(false)}
        onPick={pick}
      />
    </>
  );
}
