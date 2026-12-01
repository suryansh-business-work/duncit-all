import { useRef, useState, type ChangeEvent } from 'react';
import { useMutation } from '@apollo/client/react';
import AddIcon from '@mui/icons-material/Add';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import type { WaImportResult } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { fileToBase64, parseApiError } from '@duncit/utils';
import { WA_IMPORT_USER_LEADS } from '../../tools/whatsapp/whatsappQueries';
import CleanDataButton from '../CleanDataButton';
import CreateLeadDialog from '../CreateLeadDialog';

/** New, Import and Clean: the ways leads come in and bad ones go out. */
export default function LeadsToolbar({ onChanged }: Readonly<{ onChanged: () => void }>) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [importLeads, { loading }] = useMutation<{ waImportUserLeads: WaImportResult | null }>(WA_IMPORT_USER_LEADS);

  const importFile = async (file: File) => {
    try {
      const res = await importLeads({ variables: { file_base64: await fileToBase64(file) } });
      const counts = res.data?.waImportUserLeads;
      notifySuccess(
        t('crmWaLeads.toolbar.imported', {
          vars: { imported: counts?.imported ?? 0, duplicates: counts?.duplicates ?? 0, skipped: counts?.skipped ?? 0 },
        }),
      );
      onChanged();
    } catch (error) {
      logs.portal.crm.error('user-leads', 'onImport', { error, msg: 'Failed to import user leads' });
      notifyError(parseApiError(error, t('crmWaLeads.toolbar.importFailed')));
    }
  };

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) fireAndForget(importFile(file), logs.portal.crm, 'user-leads', 'import');
  };

  return (
    <>
      <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" hidden aria-label={t('crm.userLeads.import')} onChange={onPick} data-testid="wa-import-input" />
      <DuncitButton size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
        {t('crmWaLeads.toolbar.add')}
      </DuncitButton>
      <DuncitButton size="small" startIcon={<UploadFileIcon />} loading={loading} onClick={() => fileRef.current?.click()}>
        {t('crm.userLeads.import')}
      </DuncitButton>
      <CleanDataButton onCleaned={onChanged} />
      <CreateLeadDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={onChanged} />
    </>
  );
}
