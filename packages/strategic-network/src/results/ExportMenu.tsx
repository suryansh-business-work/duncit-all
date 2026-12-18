import { useState } from 'react';
import { Menu, MenuItem } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { useApolloClient } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import type { StrategicExport, StrategicExportFormat } from '@duncit/gql-types';
import { downloadBase64File } from '@duncit/utils';
import { answerOf, attempt } from '../attempt';
import { useTranslation } from '../i18n';
import { STRATEGIC_EXPORT } from '../queries';

interface Props {
  /** The same matches the table shows. */
  variables: { anchor_id: string; job_id: string | null; query: object | null };
}

/** The table's matches as a file. It is made for this person and downloaded straight away; no link to it exists. */
export default function ExportMenu({ variables }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (format: StrategicExportFormat) => {
    setAnchor(null);
    setBusy(true);
    await attempt(async () => {
      const result = await client.query<{ strategicExport: StrategicExport }>({ query: STRATEGIC_EXPORT, variables: { ...variables, format }, fetchPolicy: 'no-cache' });
      const file = answerOf(result).strategicExport;
      downloadBase64File(file.base64, file.filename, file.mime_type);
      notifySuccess(t('strategic.actions.exported', { vars: { count: file.count, total: file.total } }));
    });
    setBusy(false);
  };

  return (
    <>
      <DuncitButton size="small" startIcon={<DownloadIcon />} loading={busy} aria-haspopup="menu" aria-expanded={anchor !== null} onClick={(event) => setAnchor(event.currentTarget)} data-testid="strategic-export">
        {t('strategic.actions.export')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => save('PDF')}>{t('strategic.actions.exportPdf')}</MenuItem>
        <MenuItem onClick={() => save('XLSX')}>{t('strategic.actions.exportXlsx')}</MenuItem>
      </Menu>
    </>
  );
}
