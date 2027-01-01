import { useMutation } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import type { GigJob } from '@duncit/utils';
import { SET_GIG_JOB_STATUS } from '../documents';

/** The poster's close (after a confirm) or reopen; Edit sits in the header. */
export default function GigOwnerActions({ job }: Readonly<{ job: GigJob }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [setStatus, { loading }] = useMutation(SET_GIG_JOB_STATUS);
  const open = job.status === 'OPEN';

  const toggle = async () => {
    if (open) {
      const ok = await confirm({
        title: t('gigJobs.detail.closeConfirmTitle'),
        message: t('gigJobs.detail.closeConfirmBody'),
        confirmLabel: t('gigJobs.detail.close'),
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await setStatus({ variables: { id: job.id, status: open ? 'CLOSED' : 'OPEN' } });
      notifySuccess(t('gigJobs.detail.statusSaved'));
    } catch {
      notifyError(t('gigJobs.detail.statusFailed'));
    }
  };

  return (
    <DuncitButton
      variant="outlined"
      color={open ? 'error' : 'primary'}
      onClick={toggle}
      loading={loading}
      disabled={loading}
      sx={{ borderRadius: 999, minHeight: 48, flex: 1 }}
    >
      {open ? t('gigJobs.detail.close') : t('gigJobs.detail.reopen')}
    </DuncitButton>
  );
}
