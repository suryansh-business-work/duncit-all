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
import { NEARBY_EXPORT } from '../nearby/nearbyQueries';
import { STRATEGIC_EXPORT } from '../queries';

type File = Pick<StrategicExport, 'base64' | 'filename' | 'mime_type' | 'count' | 'total'>;

/** A researched network, or a nearby list: each has its own report. */
const REPORTS = {
  network: { query: STRATEGIC_EXPORT, pick: (data: Record<string, File>) => data.strategicExport },
  nearby: { query: NEARBY_EXPORT, pick: (data: Record<string, File>) => data.strategicNearbyExport },
} as const;

interface Props {
  /** The same matches the table shows. */
  variables: { anchor_id: string; job_id?: string | null; query: object | null };
  report?: keyof typeof REPORTS;
}

/** The table's matches as a file. It is made for this person and downloaded straight away; no link to it exists. */
export default function ExportMenu({ variables, report = 'network' }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (format: StrategicExportFormat) => {
    setAnchor(null);
    setBusy(true);
    await attempt(async () => {
      const { query, pick } = REPORTS[report];
      const file = pick(answerOf(await client.query<Record<string, File>>({ query, variables: { ...variables, format }, fetchPolicy: 'no-cache' })));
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
