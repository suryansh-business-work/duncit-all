import { useId, useMemo, type KeyboardEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import SendIcon from '@mui/icons-material/Send';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n/useTranslation';
import { isSendKey } from '../askLogic';
import { blankQuestion, makeLearningAskSchema, type AskFormValues } from './ask.types';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_LOGGER } from '../../learning-player/learning';

export interface AskFormProps {
  /** Takes the question; the box clears at once so the next one can be written while this one is answered. */
  onSubmit: (question: string) => void;
  /** A question is being answered: the box stays open to write in, but nothing more is sent yet. */
  busy: boolean;
  autoFocus?: boolean;
}

/** The box a question is written in: Enter sends, Shift+Enter is a new line, and the shared length rules apply. */
export default function AskForm({ onSubmit, busy, autoFocus = false }: Readonly<AskFormProps>) {
  const { t } = useTranslation();
  const fieldId = useId();
  const schema = useMemo(() => makeLearningAskSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<AskFormValues, unknown, AskFormValues>({
    defaultValues: blankQuestion(),
    resolver: zodResolver(schema),
    mode: 'onSubmit',
  });

  const submit = handleSubmit(({ question }) => {
    onSubmit(question);
    reset(blankQuestion());
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isSendKey(event)) return;
    event.preventDefault();
    if (!busy) fireAndForget(submit(), LEARNING_LOGGER, 'LearningAskForm', 'submit');
  };

  return (
    <form onSubmit={submit} noValidate data-testid="learning-ask-form">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <RhfTextField
          control={control}
          name="question"
          id={fieldId}
          label={t('learning.ask.composerLabel')}
          placeholder={t('learning.ask.composerPlaceholder')}
          hint={t('learning.ask.composerHint')}
          multiline
          minRows={1}
          maxRows={6}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the box the person just opened (WCAG 2.4.3)
          autoFocus={autoFocus}
          onKeyDown={onKeyDown}
        />
        <DuncitButton type="submit" variant="contained" disabled={busy} endIcon={<SendIcon />} sx={{ flexShrink: 0, mt: 1 }}>
          {t('learning.ask.send')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
