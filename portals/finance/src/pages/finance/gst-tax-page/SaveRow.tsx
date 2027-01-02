import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

/** The end of each GST form: the server's refusal, if any, and its Save button. */
export default function SaveRow({ busy, dirty, errorMessage }: Readonly<{ busy: boolean; dirty: boolean; errorMessage?: string | null }>) {
  const { t } = useTranslation();
  return (
    <>
      {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton type="submit" variant="contained" loading={busy} disabled={!dirty || busy}>
          {t('finance.gstSetup.save')}
        </DuncitButton>
      </Stack>
    </>
  );
}
