import { useMutation } from '@apollo/client/react';
import CloudSyncIcon from '@mui/icons-material/CloudSync';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { errorMessage, formatCount } from '../../lib/format';
import { BACKFILL_UPLOADED_FILES, type BackfillData } from './queries';

/**
 * SUPER_ADMIN only: page through ImageKit and record every file the console
 * does not know yet — the files uploaded before uploads were recorded. It is
 * idempotent on the server, so running it twice adds nothing the second time.
 */
export default function BackfillButton({ onDone }: Readonly<{ onDone: () => void }>) {
  const { t, locale } = useTranslation();
  const confirm = useConfirm();
  const [backfill, { loading }] = useMutation<BackfillData>(BACKFILL_UPLOADED_FILES);

  const run = async () => {
    const ok = await confirm({
      title: t('uploads.dashboard.backfillConfirmTitle'),
      message: t('uploads.dashboard.backfillConfirmMessage'),
      confirmLabel: t('uploads.dashboard.backfillConfirm'),
    });
    if (!ok) return;
    try {
      const { data } = await backfill();
      const result = data?.backfillUploadedFiles;
      notifySuccess(
        t('uploads.dashboard.backfillDone', {
          vars: { scanned: formatCount(result?.scanned ?? 0, locale), added: formatCount(result?.added ?? 0, locale) },
        }),
      );
      onDone();
    } catch (error: unknown) {
      notifyError(errorMessage(error, t('uploads.dashboard.backfillFailed')));
    }
  };

  return (
    <DuncitButton variant="outlined" startIcon={<CloudSyncIcon />} disabled={loading} onClick={run} data-testid="uploads-backfill">
      {loading ? t('uploads.dashboard.backfillRunning') : t('uploads.dashboard.backfill')}
    </DuncitButton>
  );
}
