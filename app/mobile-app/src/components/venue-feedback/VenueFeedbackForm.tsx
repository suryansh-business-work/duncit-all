import { useController } from 'react-hook-form';
import { Text } from 'tamagui';
import { VENUE_FEEDBACK_LIMITS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { PinnedScroll } from '@/components/PinnedScroll';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import type { MyVenueFeedback } from '@/hooks/useVenueFeedback';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueFeedbackForm } from './useVenueFeedbackForm';
import { VenueFeedbackRatings } from './VenueFeedbackRatings';
import { VenueFeedbackTags } from './VenueFeedbackTags';
import { VenueFeedbackVisits } from './VenueFeedbackVisits';

interface Props {
  data: MyVenueFeedback;
  firstVisitId: string;
  /** Read the feedback again after a send, so the form shows what is stored. */
  onSaved: () => Promise<unknown>;
}

/**
 * A guest's Duncit feedback on one visit: the visit, overall stars, optional
 * stars per category, a comment, quick notes and the follow-up consent (off
 * until ticked). Tamagui twin of mWeb's venue feedback form — same schema,
 * same limits, same copy. Send is pinned, so the form owns the scroll that
 * keeps room for it.
 */
export function VenueFeedbackForm({ data, firstVisitId, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const form = useVenueFeedbackForm(data, firstVisitId, onSaved);
  const { control, sending } = form;
  const followUp = useController({ control, name: 'followUpConsent' });

  return (
    <PinnedScroll
      barTestID="venue-feedback-send-bar"
      bar={
        <>
          <DuncitButton
            testID="venue-feedback-submit"
            label={t(form.editing ? 'venueFeedback.form.update' : 'venueFeedback.form.submit')}
            fullWidth
            loading={sending}
            onPress={form.send}
          />
          {form.sent ? (
            <Text testID="venue-feedback-sent" role="status" fontSize={13} color="$success">
              {t('venueFeedback.form.sent')}
            </Text>
          ) : null}
          {form.failure ? (
            <Text testID="venue-feedback-failed" role="alert" fontSize={13} color="$danger">
              {form.failure}
            </Text>
          ) : null}
        </>
      }
    >
      <SurfaceCard gap={16} testID="venue-feedback-form">
        <VenueFeedbackVisits visits={data.eligible} value={form.experienceId} onPick={form.pick} />
        {form.editing ? (
          <Text testID="venue-feedback-editing" fontSize={13} color="$muted">
            {t('venueFeedback.form.editing')}
          </Text>
        ) : null}
        <VenueFeedbackRatings control={control} categories={data.categories} disabled={sending} />
        <FormTextField
          control={control}
          name="comment"
          label={t('venueFeedback.form.comment')}
          hint={t('venueFeedback.form.commentHint')}
          multiline
          numberOfLines={4}
          maxLength={VENUE_FEEDBACK_LIMITS.commentMax}
          editable={!sending}
        />
        <VenueFeedbackTags control={control} />
        <ToggleRow
          testID="venue-feedback-follow-up"
          label={t('venueFeedback.form.followUp')}
          value={followUp.field.value}
          onChange={followUp.field.onChange}
          disabled={sending}
        />
      </SurfaceCard>
    </PinnedScroll>
  );
}
