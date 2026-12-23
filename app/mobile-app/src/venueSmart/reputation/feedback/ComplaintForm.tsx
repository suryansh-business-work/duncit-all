import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { VenueComplaintStatus } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import {
  VenueSmartReputationSuggestResolutionDocument,
  VenueSmartReputationUpdateComplaintDocument,
} from '../mutations';
import { DoneLine, HelpLine } from '../parts';
import { makeComplaintSchema, REPUTATION_LIMITS, type ComplaintValues } from '../schemas';
import type { FeedbackItem } from '../useReputation';

interface Props {
  venueId: string;
  feedbackId: string;
  complaint: NonNullable<FeedbackItem['complaint']>;
  aiOn: boolean;
  onChanged: (item: FeedbackItem) => void;
}

const STATUSES = Object.values(VenueComplaintStatus);
const AUTH = { auth: true } as const;

/**
 * Handle a complaint: move it on, assign it to a staff member, add a note for
 * the team — and, while AI is on, ask for suggested next steps.
 */
export function ComplaintForm({
  venueId,
  feedbackId,
  complaint,
  aiOn,
  onChanged,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const action = useVenueSmartAction('updateComplaint', t('venueReputation.common.failed'));
  const schema = useMemo(() => makeComplaintSchema(t), [t]);
  const defaults = { status: complaint.status, assignee: complaint.assignee, note: '' };
  const { control, handleSubmit, reset, setValue, watch } = useForm<ComplaintValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const ids = { venue_id: venueId, feedback_id: feedbackId };

  const show = () => {
    reset(defaults);
    action.clear();
    setOpen(true);
  };
  const save = handleSubmit(async ({ status, assignee, note }) => {
    const input = { status, assignee, ...(note ? { note } : {}) };
    const saved = await action.run(() =>
      graphqlRequest(VenueSmartReputationUpdateComplaintDocument, { ...ids, input }, AUTH),
    );
    if (!saved) return;
    setOpen(false);
    setDone(t('venueReputation.feedback.updated'));
    onChanged(saved.updateVenueComplaint);
  });
  const close = () => {
    setOpen(false);
    action.clear();
  };
  const suggest = async () => {
    const answer = await action.run(() =>
      graphqlRequest(VenueSmartReputationSuggestResolutionDocument, ids, AUTH),
    );
    if (answer) setSuggestion(answer.suggestVenueComplaintResolution);
  };

  return (
    <YStack gap={8}>
      <XStack flexWrap="wrap" gap={8}>
        <DuncitButton
          testID={`reputation-complaint-${feedbackId}-update`}
          label={t('venueReputation.feedback.update')}
          variant="outline"
          size="sm"
          onPress={show}
        />
        {aiOn ? (
          <DuncitButton
            testID={`reputation-complaint-${feedbackId}-suggest`}
            label={t('venueReputation.feedback.suggest')}
            variant="soft"
            size="sm"
            disabled={action.busy}
            onPress={() => fireAndForget(suggest())}
          />
        ) : null}
      </XStack>
      {open ? null : (
        <ActionError message={action.error} testID={`reputation-complaint-${feedbackId}-error`} />
      )}
      <DoneLine message={done} testID={`reputation-complaint-${feedbackId}-done`} />
      {suggestion ? (
        <YStack testID={`reputation-complaint-${feedbackId}-suggestion`} gap={4}>
          <Text fontSize={13} fontWeight="600" color="$color">
            {t('venueReputation.feedback.suggestion')}
          </Text>
          <Text fontSize={14} color="$color" lineHeight={20}>
            {suggestion}
          </Text>
          <HelpLine text={t('venueReputation.overview.aiNote')} />
        </YStack>
      ) : null}
      <DuncitDialog
        open={open}
        onClose={close}
        testID="reputation-complaint-dialog"
        title={t('venueReputation.feedback.update')}
        closeLabel={t('venueReputation.common.close')}
        showCloseButton={false}
        footer={
          <ConfirmFooter
            cancelLabel={t('venueReputation.common.cancel')}
            confirmLabel={t('venueReputation.common.save')}
            busy={action.busy}
            destructive={false}
            cancelTestID="reputation-complaint-cancel"
            confirmTestID="reputation-complaint-save"
            onCancel={close}
            onConfirm={() => fireAndForget(save())}
          />
        }
      >
        <YStack gap={12}>
          <StatementChoice<VenueComplaintStatus>
            testID="reputation-complaint-status"
            label={t('venueReputation.feedback.complaint')}
            options={STATUSES.map((value) => ({
              value,
              label: t(`venueReputation.feedback.complaintStatus.${value}`),
            }))}
            value={watch('status')}
            onChange={(next) => setValue('status', next)}
          />
          <FormTextField
            control={control}
            name="assignee"
            label={t('venueReputation.feedback.assignee')}
            hint={t('venueReputation.feedback.assigneeHint')}
            maxLength={REPUTATION_LIMITS.assigneeMax}
          />
          <FormTextField
            control={control}
            name="note"
            label={t('venueReputation.feedback.note')}
            hint={t('venueReputation.feedback.noteHint')}
            maxLength={REPUTATION_LIMITS.noteMax}
            multiline
            numberOfLines={4}
          />
          <ActionError message={action.error} testID="reputation-complaint-dialog-error" />
        </YStack>
      </DuncitDialog>
    </YStack>
  );
}
