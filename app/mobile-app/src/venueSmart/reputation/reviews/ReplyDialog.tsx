import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { VenueReplyStyle } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import {
  VenueSmartReputationDraftReplyDocument,
  VenueSmartReputationSaveReplyDocument,
} from '../mutations';
import { HelpLine } from '../parts';
import { makeReplySchema, REPUTATION_LIMITS, type ReplyValues } from '../schemas';
import type { GoogleReview } from '../useReputation';
import type { ReplyAi } from './ReviewList';

interface Props {
  open: boolean;
  venueId: string;
  review: GoogleReview;
  ai: ReplyAi;
  onClose: () => void;
  /** The reply is in the approval queue. */
  onSaved: () => void;
}

const STYLES = Object.values(VenueReplyStyle);

/**
 * Write or edit a reply, or let AI draft one in the picked tone first. Saving
 * puts it in the approval queue: nothing reaches Google until it is approved.
 */
export function ReplyDialog({ open, venueId, review, ai, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [style, setStyle] = useState<VenueReplyStyle>(ai.style);
  const { accent } = useThemeColors();
  const action = useVenueSmartAction('saveReviewReply', t('venueReputation.common.failed'));
  const schema = useMemo(() => makeReplySchema(t), [t]);
  const { control, handleSubmit, reset, setValue } = useForm<ReplyValues>({
    resolver: zodResolver(schema),
    defaultValues: { text: review.reply },
  });
  const auth = { auth: true } as const;
  const ids = { venue_id: venueId, review_name: review.name };

  // Each time it opens: the saved reply (or nothing) and the venue's own tone.
  useEffect(() => {
    if (!open) return;
    reset({ text: review.reply });
    setStyle(ai.style);
  }, [open, reset, review.reply, ai.style]);

  const draft = async () => {
    const answer = await action.run(() =>
      graphqlRequest(VenueSmartReputationDraftReplyDocument, { ...ids, style }, auth),
    );
    if (answer) setValue('text', answer.draftVenueReviewReply.text, { shouldValidate: true });
  };
  const save = handleSubmit(async ({ text }) => {
    const saved = await action.run(() =>
      graphqlRequest(VenueSmartReputationSaveReplyDocument, { ...ids, text }, auth),
    );
    if (saved) onSaved();
  });
  const close = () => {
    action.clear();
    onClose();
  };

  return (
    <DuncitDialog
      open={open}
      onClose={close}
      testID="reputation-reply-dialog"
      title={t(review.reply ? 'venueReputation.reviews.edit' : 'venueReputation.reviews.write')}
      closeLabel={t('venueReputation.common.close')}
      showCloseButton={false}
      footer={
        <ConfirmFooter
          cancelLabel={t('venueReputation.common.cancel')}
          confirmLabel={t('venueReputation.reviews.sendForApproval')}
          busy={action.busy}
          destructive={false}
          cancelTestID="reputation-reply-cancel"
          confirmTestID="reputation-reply-save"
          onCancel={close}
          onConfirm={() => fireAndForget(save())}
        />
      }
    >
      <YStack gap={12}>
        {ai.on ? (
          <YStack gap={8}>
            <StatementChoice<VenueReplyStyle>
              testID="reputation-reply-style"
              label={t('venueReputation.reviews.style')}
              options={STYLES.map((value) => ({
                value,
                label: t(`venueReputation.reviews.styles.${value}`),
              }))}
              value={style}
              onChange={setStyle}
            />
            <DuncitButton
              testID="reputation-reply-draft"
              label={t('venueReputation.reviews.draftAi')}
              variant="soft"
              tone="neutral"
              icon={<MaterialIcons name="auto-awesome" size={18} color={accent} />}
              fullWidth
              disabled={action.busy}
              onPress={() => fireAndForget(draft())}
            />
          </YStack>
        ) : null}
        <FormTextField
          control={control}
          name="text"
          label={t('venueReputation.reviews.replyLabel')}
          hint={t('venueReputation.reviews.replyHint')}
          maxLength={REPUTATION_LIMITS.replyMax}
          multiline
          numberOfLines={5}
          required
        />
        <ActionError message={action.error} testID="reputation-reply-error" />
        <HelpLine text={t('venueReputation.google.notEndorsed')} />
      </YStack>
    </DuncitDialog>
  );
}
