import { formResolver } from '../../../utils/form-resolver';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { hasHiddenQuickError, quickStartValues, type QuickResubmit } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { HostResubmitPodDocument, ResubmitVenuesDocument } from '@/graphql/host-manage';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { ResubmitFooter } from '../ResubmitFooter';
import {
  buildHostResubmitInput,
  makePodResubmitSchema,
  podResubmitInitialValues,
  type HostPodForResubmit,
  type PodResubmitValues,
  type ResubmitVenueOption,
  type VenueOfferPrefill,
} from '../pod-resubmit.form';
import { useTranslation } from '@/hooks/useTranslation';

import { ResubmitFields } from './ResubmitFields';
import { ResubmitModal } from './ResubmitModal';

interface Props {
  pod: HostPodForResubmit | null;
  onClose: () => void;
  onSaved: () => void;
  /**
   * The terms of the offer the venue declined (or let expire): the form starts
   * from them at the pod's venue — window, space, pets, pricing option, amount,
   * the points and the note — so a new offer is an edit of the last one.
   */
  offerPrefill?: VenueOfferPrefill | null;
  /** Fast mode: a bottom sheet asking only for the venue, time and price. */
  quick?: QuickResubmit;
}

/** The prefill's own terms, as a value: a parent that rebuilds the object (or
 * hands over a whole chat move) each render never resets what was typed. */
const prefillKeyOf = (prefill: VenueOfferPrefill | null | undefined): string =>
  prefill
    ? JSON.stringify({
        model: prefill.model,
        rate: prefill.rate,
        offerings: prefill.offerings,
        note: prefill.note,
        start_at: prefill.start_at,
        end_at: prefill.end_at,
        space_label: prefill.space_label,
        pets: prefill.pets,
      })
    : '';

/** Full edit + resubmission sheet for a venue-rejected pod: pick a different
 * venue or time, the spots from the venue's minimum, how the venue is paid and
 * what the host needs from it, update the details and send the offer again —
 * the same pod is reused, no new pod is created. RN twin of mWeb's
 * PodResubmitDialog. */
export function PodResubmitDialog({
  pod,
  onClose,
  onSaved,
  offerPrefill,
  quick,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [venues, setVenues] = useState<ResubmitVenueOption[]>([]);
  const schema = useMemo(() => makePodResubmitSchema(t), [t]);
  const prefillKey = prefillKeyOf(offerPrefill);
  const prefill = useMemo<VenueOfferPrefill | null>(
    () => (prefillKey ? (JSON.parse(prefillKey) as VenueOfferPrefill) : null),
    [prefillKey],
  );
  const fast = !!quick;
  const startValues = useMemo(() => {
    const values = podResubmitInitialValues(pod, prefill);
    return fast ? quickStartValues(values) : values;
  }, [pod, prefill, fast]);
  const [more, setMore] = useState(false);
  const form = useForm<PodResubmitValues, unknown, PodResubmitValues>({
    resolver: formResolver<PodResubmitValues>(schema),
    defaultValues: startValues,
  });
  const { handleSubmit, reset } = form;

  useEffect(() => {
    reset(startValues);
    setError(null);
    setMore(false);
  }, [startValues, reset]);

  useEffect(() => {
    if (!pod) return undefined;
    let active = true;
    graphqlRequest(ResubmitVenuesDocument, undefined, { auth: true })
      .then((res) => {
        if (active) setVenues(res.publicVenues ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pod]);

  const submit = handleSubmit(
    async (values) => {
      /* istanbul ignore next -- the dialog only mounts with a pod */
      if (!pod) return;
      setBusy(true);
      setError(null);
      try {
        const input = buildHostResubmitInput(values);
        await quick?.beforeSend?.(input);
        await graphqlRequest(
          HostResubmitPodDocument,
          { pod_doc_id: pod.id, input },
          { auth: true },
        );
        onSaved();
      } catch (err) {
        setError(err instanceof Error ? err.message : t('mweb.hostManage.couldNotResubmitThePod'));
      } finally {
        setBusy(false);
      }
    },
    // A fault in a folded field would otherwise stop the send with nothing to see.
    (errors) => setMore((open) => open || hasHiddenQuickError(errors)),
  );

  const dismiss = busy ? undefined : onClose;
  const footer = (
    <ResubmitFooter
      busy={busy}
      onCancel={dismiss}
      onSubmit={() => fireAndForget(submit())}
      submitLabel={quick?.cta}
    />
  );
  const body = (
    <YStack gap={spacing.md} paddingBottom={6}>
      {quick ? (
        <Text testID="pod-resubmit-hint" fontSize={13} color="$muted">
          {quick.hint}
        </Text>
      ) : null}
      <ResubmitFields
        form={form}
        venues={venues.filter((venue) => venue.id !== quick?.excludeVenueId)}
        folded={fast && !more}
        keepWindow={quick?.keepWindow}
      />
      {quick && !more ? (
        <DuncitButton
          testID="pod-resubmit-more"
          variant="ghost"
          label={quick.moreLabel}
          onPress={() => setMore(true)}
        />
      ) : null}
      {error ? (
        <Text role="alert" testID="pod-resubmit-error" fontSize={12.5} color="$danger">
          {error}
        </Text>
      ) : null}
    </YStack>
  );

  if (quick) {
    return (
      <DuncitDialog
        open={!!pod}
        onClose={() => dismiss?.()}
        testID="pod-resubmit-dialog"
        title={quick.title}
        closeLabel={t('mweb.common.close')}
        showCloseButton={false}
        footer={footer}
      >
        {body}
      </DuncitDialog>
    );
  }
  return (
    <ResubmitModal visible={!!pod} dismiss={dismiss} footer={footer}>
      {body}
    </ResubmitModal>
  );
}
