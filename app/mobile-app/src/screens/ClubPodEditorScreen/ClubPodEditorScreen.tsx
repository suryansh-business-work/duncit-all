import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { clubAdminVenueOptions } from '@duncit/utils';

import { StackScreen } from '@/components/StackScreen';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { CreatePodStepper, type ClubAdminStepperMode } from '@/components/create-pod';
import { useClubAdminPodEditor } from '@/hooks/useClubAdminPodEditor';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

type EditorRoute = RouteProp<RootStackParamList, 'ClubPodEditor' | 'ClubPodEdit'>;

/** Fallbacks keep the pricing panel rendering while settings load. */
const BLANK_FINANCE = { platform_fee_pct: 0, gst_pct: 0, currency_symbol: '₹' };

/** The host flow's draft hooks, which Club Admin mode never reaches — the
 * stepper writes through `clubAdmin.submit` instead. */
const noDraft = async () => '';
const noPublish = async () => undefined;

/**
 * The Club Admin's pod editor — /clubs/:clubId/pods/new and
 * /clubs/:clubId/pods/:podId/edit, the twin of mWeb's `PodEditorPage` over
 * `useClubAdminPodEditor` (rule 27). It is the host's Create Pod stepper in
 * Club Admin mode: the club pinned, no draft, an optional assign-hosts field,
 * and the last step writing through the club-admin mutations. A save lands
 * back on the club's pods with a notice.
 */
export function ClubPodEditorScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { params } = useRoute<EditorRoute>();
  const { clubId } = params;
  const podId = 'podId' in params ? params.podId : undefined;
  const editor = useClubAdminPodEditor(clubId, podId);
  const { club, options } = editor;
  const title = podId ? t('clubAdmin.pods.editPod') : t('clubAdmin.pods.newPod');

  const mode: ClubAdminStepperMode | null = club
    ? {
        club,
        initialHosts: editor.initialHosts,
        searchHosts: editor.searchHosts,
        submitLabel: podId ? t('mweb.hostManage.saveChanges') : t('mweb.createPod.createPod'),
        busyLabel: podId ? t('mweb.hostPodActions.saving') : t('mweb.createPod.creating'),
        draftLabel: t('clubAdmin.editor.saveDraft'),
        // An existing pod has a host who sees it: mark what they cannot change.
        lockNotes: !!podId,
        submit: async (input, hostIds, options) => {
          const notice = await editor.submit(input, hostIds, options);
          navigation.popTo('ClubPods', { clubId, notice: options?.draft ? 'draft' : notice });
        },
      }
    : null;

  return (
    <StackScreen title={title} testID="club-pod-editor-screen">
      {editor.isLoading ? (
        <YStack flex={1} alignItems="center" justifyContent="center">
          <Spinner
            role="progressbar"
            aria-label={t('mweb.a11y.loading')}
            testID="club-pod-editor-loading"
            color="$primary"
          />
        </YStack>
      ) : null}
      {editor.hasError ? (
        <YStack paddingVertical={16} paddingHorizontal={spacing.screen}>
          <LoadErrorNotice testID="club-pod-editor-error" onRetry={editor.refetch} />
        </YStack>
      ) : null}
      {editor.notFound ? (
        <Text
          testID="club-pod-editor-not-found"
          padding={16}
          paddingHorizontal={spacing.screen}
          fontSize={14}
          color="$muted"
        >
          {t('clubAdmin.editor.notFound')}
        </Text>
      ) : null}
      {club && options && mode ? (
        <CreatePodStepper
          initialValues={editor.initialValues}
          initialStep={0}
          initialDraftId={null}
          clubs={[club]}
          locations={options.locations ?? []}
          venues={clubAdminVenueOptions(options.publicVenues ?? [], [], club)}
          products={options.availablePodProducts ?? []}
          subCategories={options.subCategories ?? []}
          hostCategories={[]}
          viewerUserId={editor.viewerUserId}
          finance={options.publicFinanceSettings ?? BLANK_FINANCE}
          onSaveDraft={noDraft}
          onModerate={editor.moderate}
          onPublish={noPublish}
          clubAdmin={mode}
        />
      ) : null}
    </StackScreen>
  );
}
