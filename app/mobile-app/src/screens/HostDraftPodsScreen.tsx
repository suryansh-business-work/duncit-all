import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { logs } from '@duncit/logs';

import { DraftDeleteConfirm } from '@/components/host-manage/DraftDeleteConfirm';
import { HostDraftsSection } from '@/components/host-manage/HostDraftsSection';
import { HostPodsTabScreen } from '@/components/host-pods-pages/HostPodsTabScreen';
import { YourPodRow } from '@/components/host-pods-pages/HostPodsRows';
import { useAppSettings } from '@/hooks/useAppSettings';
import { useHostDrafts } from '@/hooks/useHostDrafts';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The pods started in Create a Pod — each with its time left, Continue and Delete. */
function AutosavedDrafts() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { draftRetentionDays } = useAppSettings();
  const { drafts, isLoading, remove } = useHostDrafts();
  const [target, setTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // A refused delete re-reads the list; once the draft is not in it, there is nothing left to confirm.
  useEffect(() => {
    if (target && !isLoading && !drafts.some((draft) => draft.id === target)) setTarget(null);
  }, [target, drafts, isLoading]);

  const closeConfirm = () => {
    setTarget(null);
    setDeleteError(null);
  };
  const doDelete = async (id: string) => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await remove(id);
      closeConfirm();
    } catch (error) {
      // The sheet stays open so the host can retry, and says why.
      logs.mobileApp.warn('HostDraftPodsScreen', 'deleteDraft', { error });
      setDeleteError(t('mweb.hostManage.draftDeleteFailed'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <YStack gap={12}>
      <HostDraftsSection
        drafts={drafts}
        isLoading={isLoading}
        onContinue={(draftId) => navigation.navigate('CreatePod', { draftId })}
        onDelete={setTarget}
      />
      <Text testID="draft-rule-hint" fontSize={13} color="$muted" paddingHorizontal={4}>
        {t('studioMenu.pods.draftRuleInfo', { vars: { days: draftRetentionDays } })}
      </Text>
      {target ? (
        <DraftDeleteConfirm
          open
          busy={deleting}
          error={deleteError}
          onCancel={closeConfirm}
          onConfirm={() => fireAndForget(doDelete(target))}
        />
      ) : null}
    </YStack>
  );
}

/** Draft Pods (/host/draft-pods): autosaved drafts with the auto-delete rule, then saved drafts. */
export function HostDraftPodsScreen() {
  const { t } = useTranslation();
  return (
    <HostPodsTabScreen
      page="drafts"
      createAtEnd
      title={t('mweb.studioOptions.draftPods')}
      testID="host-draft-pods-screen"
      before={<AutosavedDrafts />}
      renderRow={(pod, handlers) => <YourPodRow key={pod.id} pod={pod} {...handlers} />}
    />
  );
}
