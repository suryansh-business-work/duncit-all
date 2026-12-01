import { useMemo, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { fillBlanks, readBlanks, type Blank, type Part } from './blanks';
import { answersByBlank, blanksSchema, blanksValues, type BlanksFormProps, type BlanksValues } from './blanks.types';

interface PreviewProps {
  parts: readonly Part[];
  blanks: readonly Blank[];
  answers: ReadonlyMap<string, string>;
}

/** The message as the person will read it, with what is filled in and what is still missing marked. */
function Preview({ parts, blanks, answers }: Readonly<PreviewProps>) {
  const tokenOf = (key: string) => blanks.find((blank) => blank.key === key)?.token;
  return (
    <Box sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} data-testid="blanks-preview">
      <Typography variant="body2" component="p">
        {parts.map((part) => {
          if ('text' in part) return <span key={part.at}>{part.text}</span>;
          const answer = answers.get(part.key)?.trim();
          return (
            <Box key={part.at} component="mark" sx={{ px: 0.5, borderRadius: 0.5, color: answer ? 'success.contrastText' : 'warning.contrastText', bgcolor: answer ? 'success.main' : 'warning.main' }}>
              {answer || tokenOf(part.key)}
            </Box>
          );
        })}
      </Typography>
    </Box>
  );
}

/** Every blank of a message, asked for one by one beside the message they go into. */
export default function BlanksForm({ text, max, sending, onFilled, onAsWritten, onCancel }: Readonly<BlanksFormProps>) {
  const { t } = useTranslation();
  const message = useMemo(() => readBlanks(text), [text]);
  const schema = useMemo(() => blanksSchema(t, message, max), [t, message, max]);
  const { control, handleSubmit } = useForm<BlanksValues>({ defaultValues: blanksValues(message.blanks), resolver: zodResolver(schema) });
  const answers = answersByBlank(message.blanks, { answers: useWatch({ control, name: 'answers' }) });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // The dialog is drawn over the composer's form: its submit must not be the message's.
    event.stopPropagation();
    return handleSubmit((values) => onFilled(fillBlanks(message, answersByBlank(message.blanks, values))))(event);
  };

  return (
    <form noValidate onSubmit={submit} data-testid="blanks-form">
      <Stack spacing={1.5} sx={{ pt: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {t('marketing.blanks.intro')}
        </Typography>
        <Preview parts={message.parts} blanks={message.blanks} answers={answers} />
        {message.blanks.map((blank, at) => (
          <RhfTextField
            key={blank.key}
            control={control}
            name={`answers.${at}.value`}
            label={blank.label || t('marketing.blanks.unnamed', { vars: { number: at + 1 } })}
            hint={t('marketing.blanks.insteadOf', { vars: { token: blank.token } })}
            required
          />
        ))}
        <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <DuncitButton onClick={onAsWritten} sx={{ mr: 'auto' }} data-testid="blanks-as-written">
            {t(sending ? 'marketing.blanks.sendAsWritten' : 'marketing.blanks.editMyself')}
          </DuncitButton>
          <DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={sending ? <SendIcon /> : undefined} data-testid="blanks-submit">
            {t(sending ? 'marketing.blanks.fillAndSend' : 'marketing.blanks.fill')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
