import { useId, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n/useTranslation';
import { LEARNING_COMMENT_MAX, blankComment, makeLearningCommentSchema, type CommentFormValues } from './comment.types';

export interface CommentFormProps {
  label: string;
  placeholder?: string;
  submitLabel: string;
  /** What the box starts with; a new key starts it again. */
  initialText?: string;
  autoFocus?: boolean;
  /** Resolves true when the text was taken, so the box can clear itself. */
  onSubmit: (text: string) => Promise<boolean>;
  /** Present for a reply or an edit: the box can be closed. */
  onCancel?: () => void;
}

/** The box a comment, a reply or an edit is written in: a live counter, and the shared length rules. */
export default function CommentForm({ label, placeholder, submitLabel, initialText = '', autoFocus = false, onSubmit, onCancel }: Readonly<CommentFormProps>) {
  const { t } = useTranslation();
  const fieldId = useId();
  const schema = useMemo(() => makeLearningCommentSchema(t), [t]);
  const { control, handleSubmit, reset, watch, formState } = useForm<CommentFormValues, unknown, CommentFormValues>({
    defaultValues: blankComment(initialText),
    resolver: zodResolver(schema),
    mode: 'onSubmit',
  });
  const length = watch('text').length;

  const submit = handleSubmit(async ({ text }) => {
    if (await onSubmit(text)) reset(blankComment());
  });

  return (
    <form onSubmit={submit} noValidate data-testid="comment-form">
      <Stack spacing={0.5}>
        <RhfTextField
          control={control}
          name="text"
          id={fieldId}
          label={label}
          placeholder={placeholder}
          multiline
          minRows={2}
          maxRows={8}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the box the person just opened (WCAG 2.4.3)
          autoFocus={autoFocus}
          hint={t('learning.comments.counter', { vars: { count: length, max: LEARNING_COMMENT_MAX } })}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          {onCancel && (
            <DuncitButton variant="text" onClick={onCancel} disabled={formState.isSubmitting}>
              {t('learning.comments.cancel')}
            </DuncitButton>
          )}
          <DuncitButton type="submit" variant="contained" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? t('learning.comments.posting') : submitLabel}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
