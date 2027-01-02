import { useEffect, useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  Alert,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { hasHiddenQuickError, quickStartValues, type QuickResubmit } from '@duncit/utils';
import { useAskTranslation } from './ask-translation';
import ResubmitFields from './ResubmitFields';
import { bottomSheetSx } from './bottom-sheet';
import {
  buildHostResubmitInput,
  buildPodResubmitModerationInput,
  buildPodResubmitSchema,
  podResubmitInitialValues,
  type PodResubmitValues,
  type VenueOfferPrefill,
} from './pod-resubmit.form';
import ContentCheckAlert from '../ContentCheckAlert';
import { useContentCheck } from '../useContentCheck';
import { useHostPodActionsConfig } from '../HostPodActionsProvider';
import { HOST_RESUBMIT_POD, RESUBMIT_VENUES } from '../queries';
import type { HostPodTarget, ResubmitVenueOption } from '../types';

interface Props {
  pod: HostPodTarget | null;
  onClose: () => void;
  onSaved: () => void;
  /**
   * The terms of the offer the venue declined (or let expire): the form starts
   * from them at the pod's venue — window, space, pets, pricing option, amount,
   * the points and the note — so a new offer is an edit of the last one.
   */
  offerPrefill?: VenueOfferPrefill;
  /** Fast mode: a bottom sheet asking only for the venue, time and price. */
  quick?: QuickResubmit;
}

/** Full edit + resubmission dialog for a venue-rejected pod: pick a different
 * venue or time, the spots from the venue's minimum, how the venue is paid and
 * what the host needs from it, update the details and send the offer again —
 * the same pod is reused, no new pod is created. */
export default function PodResubmitDialog({ pod, onClose, onSaved, offerPrefill, quick }: Readonly<Props>) {
  const { labels } = useHostPodActionsConfig();
  const { t } = useAskTranslation();
  // The terms as a value, so a parent that rebuilds the object each render
  // does not reset what the host has typed since.
  const prefillKey = offerPrefill ? JSON.stringify(offerPrefill) : '';
  const prefill = useMemo<VenueOfferPrefill | null>(() => (prefillKey ? JSON.parse(prefillKey) : null), [prefillKey]);
  const fast = !!quick;
  const startValues = useMemo(() => {
    const values = podResubmitInitialValues(pod, prefill);
    return fast ? quickStartValues(values) : values;
  }, [pod, prefill, fast]);
  const [more, setMore] = useState(false);
  const form = useForm<PodResubmitValues, unknown, PodResubmitValues>({
    resolver: zodResolver(buildPodResubmitSchema(labels, t)) as unknown as Resolver<PodResubmitValues, unknown, PodResubmitValues>,
    defaultValues: startValues,
  });
  const { handleSubmit, reset, setError } = form;
  const venuesQ = useQuery<{ publicVenues: ResubmitVenueOption[] }>(RESUBMIT_VENUES, { skip: !pod });
  const [resubmit, resubmitState] = useMutation<{ hostResubmitPod: { id: string } }>(HOST_RESUBMIT_POD);
  const check = useContentCheck(setError);
  const busy = resubmitState.loading || check.checking;

  useEffect(() => {
    reset(startValues);
    setMore(false);
    check.clear();
    // `check.clear` is a fresh closure each render; re-seeding is keyed on the pod and its prefill.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startValues, reset]);

  const submit = handleSubmit(
    async (values) => {
      // The resubmitted copy is screened like any other edit — a rejected pod is
      // exactly where a host is most tempted to rewrite the details.
      const sent = await check.run(buildPodResubmitModerationInput(values), async () => {
        const input = buildHostResubmitInput(values);
        await quick?.beforeSend?.(input);
        await resubmit({ variables: { pod_doc_id: pod?.id, input } });
      });
      if (sent) onSaved();
    },
    // A fault in a folded field would otherwise stop the send with nothing to see.
    (errors) => setMore((open) => open || hasHiddenQuickError(errors)),
  );
  const venues = (venuesQ.data?.publicVenues ?? []).filter((venue) => venue.id !== quick?.excludeVenueId);

  return (
    <Dialog
      open={!!pod}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      sx={fast ? bottomSheetSx : undefined}
      data-testid="pod-resubmit-dialog"
    >
      <DialogTitle sx={{ fontWeight: 700 }}>{quick?.title ?? labels.resubmitTitle}</DialogTitle>
      <DialogContent dividers>
        <Stack
          component="form"
          id="pod-resubmit-form"
          onSubmit={submit}
          spacing={2}
          sx={{ pt: 0.5 }}
        >
          <Alert severity="info" data-testid="pod-resubmit-hint">
            {quick?.hint ?? labels.resubmitHint}
          </Alert>
          <ResubmitFields form={form} venues={venues} folded={fast && !more} keepWindow={quick?.keepWindow} />
          {fast && !more && (
            <DuncitButton onClick={() => setMore(true)} data-testid="pod-resubmit-more" sx={{ alignSelf: 'flex-start' }}>
              {quick.moreLabel}
            </DuncitButton>
          )}
          <ContentCheckAlert violations={check.blocked} title={labels.contentCheck} />
          {check.failure && (
            <Alert severity="error" data-testid="pod-resubmit-check-failure">
              {check.failure}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={busy} data-testid="pod-resubmit-cancel">
          {labels.cancel}
        </DuncitButton>
        <DuncitButton
          type="submit"
          form="pod-resubmit-form"
          variant="contained"
          loading={busy}
          data-testid="pod-resubmit-save"
          sx={{ borderRadius: 999, fontWeight: 700 }}
        >
          {busy ? labels.resubmitting : (quick?.cta ?? labels.resubmitCta)}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
