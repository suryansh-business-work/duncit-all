import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useReputationCopy } from '../../copy';
import FormActions from '../FormActions';
import { makeReplySchema, REPLY_MAX, type ReplyValues } from './reply.types';

interface Props {
  /** The reply already on Google, to edit; '' to write one. */
  text: string;
  onSubmit: (values: ReplyValues) => Promise<void>;
  onCancel: () => void;
}

/** Write or edit a reply to a Google review; it is saved for approval, never sent to Google from here. */
export default function ReplyForm({ text, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const schema = useMemo(() => makeReplySchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ReplyValues>({ resolver: zodResolver(schema), defaultValues: { text } });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="reply-form">
      <RhfTextField
        control={control}
        name="text"
        label={t('venueReputation.reviews.replyLabel')}
        hint={t('venueReputation.reviews.replyHint')}
        required
        multiline
        minRows={4}
        slotProps={{ htmlInput: { maxLength: REPLY_MAX } }}
      />
      <FormActions submitLabel={t('venueReputation.reviews.sendForApproval')} busy={formState.isSubmitting} onCancel={onCancel} testId="reply" />
    </Stack>
  );
}
