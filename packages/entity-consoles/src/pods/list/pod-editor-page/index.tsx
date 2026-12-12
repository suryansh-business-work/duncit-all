import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  PodEditorPage,
  makeNativeParityPodConfig,
  useMediaPickerBridge,
  usePodEditorState,
  type PodFormConfig,
} from '@duncit/pod-form';
import { useDateFormat, useFeatureFlag, useTranslation } from '@duncit/app-settings';
import { buildSlotLabels } from '@duncit/slots';
import { notifySuccess } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';
import MediaPickerDialog from '@duncit/media-picker';
import AiFillButton from '../../../shared/AiFillButton';
import { generateMeetingLink, meetingPlatforms } from '../meeting-platforms';
import { CREATE, POD_FOR_EDIT, UPDATE } from '../queries';
import usePodPageData from '../usePodPageData';
import usePodAiFill from './usePodAiFill';

const getClubVenueIds = (club: any): string[] => (club?.matched_venues ?? []).map((v: any) => v.id);

/** Where Back, Cancel and Save go, and what Back says. Omitted, it is the pods
 * list; the clubs console opens the editor from a pod and returns to it. */
interface AdminPodEditorProps {
  backTo?: string;
  backLabel?: string;
}

/**
 * The admin pod editor, as a page rather than a dialog: `/pods/new` and
 * `/pods/:id/edit`. It carries the club filter back to the list so cancelling
 * out of the editor returns to the same view the author left.
 */
export default function AdminPodEditorPage({
  backTo: backToProp,
  backLabel = 'Back to pods',
}: Readonly<AdminPodEditorProps>) {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const fmt = useDateFormat();
  const { t } = useTranslation();
  const slotLabels = useMemo(() => buildSlotLabels(t, 'shell.slots'), [t]);

  const clubFilter = params.get('club_id') ?? '';
  const listPath = clubFilter ? `/pods?club_id=${clubFilter}` : '/pods';
  const backTo = backToProp ?? listPath;

  const lookups = usePodPageData();
  const picker = useMediaPickerBridge();
  const [createMut] = useMutation<any>(CREATE);
  const [updateMut] = useMutation<any>(UPDATE);

  const productsFlag = useFeatureFlag('is_product_visible');
  // Native-parity base (venue slots, place charges, reel, hosts) + admin extras.
  const config = useMemo<PodFormConfig>(
    () => ({
      ...makeNativeParityPodConfig({ showProducts: productsFlag }),
      requireHosts: true,
      singleHost: true,
      showLocationZone: true,
      showInventory: true,
      showFinance: true,
      showIsActive: true,
      // Pod staff price the venue offer with the lead host's own pricing switches.
      quoteWithLeadHost: true,
      // Staff can change what the host cannot: say so under each such field.
      showHostLockedNotes: true,
    }),
    [productsFlag],
  );

  const podQuery = useQuery<any>(POD_FOR_EDIT, {
    variables: { id },
    skip: !id,
    fetchPolicy: 'network-only',
  });
  const pod = podQuery.data?.pod ?? null;

  const editor = usePodEditorState({
    config,
    editingPod: pod,
    createDefaults: { club_id: clubFilter },
    submitCreate: (input) => createMut({ variables: { input } }),
    submitUpdate: (podDocId, input) => updateMut({ variables: { id: podDocId, input } }),
    onSaved: ({ draft }) => {
      notifySuccess(draft ? 'Draft saved' : 'Saved');
      navigate(backTo);
    },
  });

  const ai = usePodAiFill({
    config,
    clubs: lookups.clubs,
    venues: lookups.approvedVenues,
    hosts: lookups.approvedHosts,
    getClubVenueIds,
  });

  return (
    <>
      <QueryGuard
        loading={podQuery.loading && !pod}
        error={podQuery.error}
        errorText={podQuery.error?.message}
        notFound={!!id && !pod}
        notFoundText="Pod not found."
        notFoundSeverity="warning"
      >
        {() => (
          <PodEditorPage
            editing={!!pod}
            eyebrow="Admin · Pods"
            onBack={() => navigate(backTo)}
            backLabel={backLabel}
            initialValues={editor.initialValues}
            config={config}
            busy={editor.busy}
            error={editor.opError}
            clubs={lookups.clubs}
            locations={lookups.locations}
            venues={lookups.approvedVenues}
            users={lookups.approvedHosts}
            products={lookups.inventoryProducts}
            finance={lookups.finance}
            getClubVenueIds={getClubVenueIds}
            meetingPlatforms={[...meetingPlatforms(t)]}
            onGenerateMeetingLink={generateMeetingLink}
            onPickImage={picker.pickImage}
            onPickVideo={picker.pickVideo}
            dateFormatter={fmt}
            slotLabels={slotLabels}
            editingPodDocId={editor.editingPodDocId}
            podClosed={editor.podClosed}
            onSubmit={editor.submit}
            onReady={ai.onReady}
            hideDraftOnEdit
            titleExtras={<AiFillButton entity="POD" onFill={ai.handleAiFill} />}
          />
        )}
      </QueryGuard>

      <MediaPickerDialog
        open={picker.pickerOpen}
        onClose={() => picker.settlePicker(null)}
        onPicked={(url) => picker.settlePicker(url)}
        folder="/pods/media"
        title={picker.title}
        seedQuery={picker.seedQuery}
        accept={picker.accept}
      />
    </>
  );
}
