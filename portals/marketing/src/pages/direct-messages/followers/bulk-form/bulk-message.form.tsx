import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { messageLength } from '../../../inbox-page/new-message-form';
import { REASON_LABEL } from '../copy';
import { BULK_MAX_LENGTH, bulkMessageSchema, type BulkMessageFormProps, type BulkMessageValues } from './bulk-message.types';

/** One message to the followers it may go to, with who is left out and why said before anything is queued. */
export default function BulkMessageForm({ preview, busy, serverError, onSubmit, onCancel }: Readonly<BulkMessageFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => bulkMessageSchema(t), [t]);
  const { control, handleSubmit } = useForm<BulkMessageValues, unknown, BulkMessageValues>({
    defaultValues: { text: '' },
    resolver: zodResolver(schema) as unknown as Resolver<BulkMessageValues, unknown, BulkMessageValues>,
    mode: 'onChange',
  });
  const text = useWatch({ control, name: 'text' });
  const nobody = preview.sendable === 0;
  const leftOut = preview.chosen - preview.sendable;

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="follower-bulk-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {t('marketing.followers.bulkRule')}
        </Typography>
        <Alert severity={nobody ? 'warning' : 'info'} data-testid="follower-bulk-preview">
          <Typography variant="body2">{nobody ? t('marketing.followers.bulkNobody') : t('marketing.followers.bulkReaches', { vars: { count: preview.sendable } })}</Typography>
          {leftOut > 0 && (
            <>
              <Typography variant="body2">{t('marketing.followers.bulkLeavesOut', { vars: { count: leftOut } })}</Typography>
              <Stack component="ul" sx={{ m: 0, pl: 2 }}>
                {preview.left_out.map(({ reason, count }) => (
                  <Typography key={reason} component="li" variant="caption">
                    {t('marketing.followers.bulkReasonCount', { vars: { why: t(REASON_LABEL[reason]), count } })}
                  </Typography>
                ))}
              </Stack>
            </>
          )}
        </Alert>
        <RhfTextField
          control={control}
          name="text"
          label={t('marketing.followers.words')}
          hint={[t('marketing.followers.bulkWordsHint'), t('marketing.followers.count', { vars: { used: messageLength(text), max: BULK_MAX_LENGTH } })].join(' ')}
          multiline
          minRows={4}
          fullWidth
          disabled={nobody}
        />
        {serverError && (
          <Alert severity="error" data-testid="follower-bulk-error">
            {serverError}
          </Alert>
        )}
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SendIcon />} loading={busy} disabled={nobody} data-testid="follower-bulk-submit">
          {t('marketing.followers.bulkSend', { vars: { count: preview.sendable } })}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
