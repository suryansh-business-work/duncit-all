import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import PeriodFields from '../PeriodFields';
import { EXPORT_FORMATS, FORMAT_LABEL, blankExport, chatExportSchema, type ChatExportFormProps, type ChatExportValues } from './chat-export.types';

/** Which days, and as what kind of file. */
export default function ChatExportForm({ busy, serverError, onSubmit, onCancel }: Readonly<ChatExportFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => chatExportSchema(t), [t]);
  const { control, handleSubmit } = useForm<ChatExportValues>({ defaultValues: blankExport(), resolver: zodResolver(schema) });
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="chat-export-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Alert severity="info">{t('marketing.chats.exportPrivacy')}</Alert>
        {serverError && <Alert severity="error">{serverError}</Alert>}
        <PeriodFields control={control} />
        <RhfSelect
          control={control}
          name="format"
          label={t('marketing.chats.format')}
          options={EXPORT_FORMATS.map((value) => ({ value, label: t(FORMAT_LABEL[value]) }))}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<DownloadIcon />} loading={busy} data-testid="chat-export-submit">
            {t('marketing.chats.download')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
