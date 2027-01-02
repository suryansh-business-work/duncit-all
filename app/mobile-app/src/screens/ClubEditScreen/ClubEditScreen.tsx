import { useMemo, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { StackScreen } from '@/components/StackScreen';
import { TwoToneHeading } from '@/components/TwoToneHeading';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { ClubEditForm } from '@/components/club-admin/club-edit/ClubEditForm';
import {
  buildClubEditInput,
  clubToEditValues,
  type ClubEditFormValues,
} from '@/components/club-admin/club-edit/club-edit.form';
import { useClubEdit } from '@/hooks/useClubEdit';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { RefreshScrollView } from '@/components/PullToRefresh';

/**
 * Edit Club Details — the twin of mWeb's /clubs/:clubId/edit (rule 27): the
 * club's own page, saved through `clubAdminUpdateClub` with the same input the
 * shared club form builds under the partner config.
 */
export function ClubEditScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ClubEdit'>>();
  const { clubId } = params;
  const { club, isLoading, hasError, notFound, refetch, save } = useClubEdit(clubId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const initialValues = useMemo(() => (club ? clubToEditValues(club) : null), [club]);

  const submit = async (values: ClubEditFormValues) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await save(buildClubEditInput(values));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('mweb.clubEdit.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <StackScreen title={t('mweb.meta.clubEdit.title')} testID="club-edit-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {club ? <TwoToneHeading lead={club.club_name} fontSize={20} /> : null}
          <Text
            testID="club-edit-back-to-pods"
            hitSlop={12}
            role="button"
            aria-label={t('clubAdmin.editClub.backToPods')}
            onPress={() => navigation.navigate('ClubPods', { clubId })}
            pressStyle={PRESS_STYLE.inline}
            fontSize={14}
            fontWeight="600"
            color="$accent"
          >
            {t('clubAdmin.editClub.backToPods')}
          </Text>
          {isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-edit-loading"
              color="$primary"
            />
          ) : null}
          {hasError ? <LoadErrorNotice testID="club-edit-error" onRetry={refetch} /> : null}
          {notFound ? (
            <Text testID="club-edit-not-found" fontSize={14} color="$muted">
              {t('clubAdmin.editClub.notFound')}
            </Text>
          ) : null}
          {saved ? (
            <Text testID="club-edit-saved" fontSize={13} color="$success">
              {t('clubAdmin.editClub.saved')}
            </Text>
          ) : null}
          {initialValues ? (
            <ClubEditForm
              initialValues={initialValues}
              busy={busy}
              error={error}
              onSubmit={(values) => fireAndForget(submit(values))}
            />
          ) : null}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
