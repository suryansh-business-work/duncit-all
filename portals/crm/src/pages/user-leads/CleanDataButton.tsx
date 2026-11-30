import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import CleaningServicesIcon from '@mui/icons-material/CleaningServices';
import type { WaCleanResult } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { WA_CLEAN_DATA } from '../tools/whatsapp/whatsappQueries';

/** Database-level cleanup: drops invalid-phone records + de-duplicates leads. */
export default function CleanDataButton({ onCleaned }: Readonly<{ onCleaned: () => void }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [clean, { loading }] = useMutation<{ waCleanData: WaCleanResult | null }>(WA_CLEAN_DATA);

  const run = async () => {
    setOpen(false);
    try {
      const res = await clean();
      const r = res.data?.waCleanData;
      if (!r) return;
      notifySuccess(
        t('crmWaLeads.toolbar.cleaned', {
          vars: { invalid: r.removed_invalid, duplicates: r.removed_duplicates, remaining: r.remaining },
        }),
      );
      onCleaned();
    } catch (error) {
      logs.portal.crm.error('user-leads', 'clean', { error });
      notifyError(parseApiError(error, t('crmWaLeads.toolbar.cleanFailed')));
    }
  };

  return (
    <>
      <DuncitButton size="small" color="warning" startIcon={<CleaningServicesIcon />} disabled={loading} onClick={() => setOpen(true)}>
        {loading ? t('crmWaLeads.toolbar.cleaning') : t('crmWaLeads.toolbar.clean')}
      </DuncitButton>
      <ConfirmDialog
        open={open}
        confirmColor="warning"
        title={t('crm.userLeads.cleanLeadData')}
        message={t('crmWaLeads.toolbar.cleanBody')}
        confirmLabel={t('crmWaLeads.toolbar.cleanNow')}
        onClose={() => setOpen(false)}
        onConfirm={() => fireAndForget(run(), logs.portal.crm, 'user-leads', 'clean')}
      />
    </>
  );
}
