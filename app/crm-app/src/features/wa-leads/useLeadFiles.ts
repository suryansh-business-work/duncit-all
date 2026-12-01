import { useState } from 'react';
import { getDocumentAsync } from 'expo-document-picker';
import { fireAndForget, logs } from '@duncit/logs';

import { EXCEL_TYPES } from '@/features/leads-list/useExcelImport';
import { readFileBase64 } from '@/features/leads-list/readFileBase64';
import { useWaAction } from '@/features/wa/useWaAction';
import type { WaPageInput } from '@/generated/graphql/graphql';
import { CrmAppExportUserLeadsDocument, CrmAppImportUserLeadsDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { shareBase64File, XLSX_MIME } from '@/services/files';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

const SCOPE = 'crm-app/WaLeadFiles';

/**
 * Leads in from an Excel or CSV file and out to one — the portal's Import and Export.
 * `query` is the set the list shows; Export writes every lead of it.
 */
export function useLeadFiles(query: WaPageInput, onImported: () => void) {
  const { t } = useTranslation();
  const { run, busy, error, clearError } = useWaAction('WaLeadFiles');
  const [imported, setImported] = useState<string | null>(null);

  const pickAndImport = () =>
    run(
      'import',
      async () => {
        const picked = await getDocumentAsync({ type: EXCEL_TYPES, copyToCacheDirectory: true });
        const file = picked.canceled ? undefined : picked.assets[0];
        if (!file) return;
        setImported(null);
        const { waImportUserLeads: counts } = await gqlRequest(CrmAppImportUserLeadsDocument, {
          file_base64: await readFileBase64(file.uri),
        });
        haptics.success();
        setImported(
          t('crmWaLeads.toolbar.imported', {
            vars: {
              imported: counts.imported,
              duplicates: counts.duplicates,
              skipped: counts.skipped,
            },
          }),
        );
        onImported();
      },
      t('crmWaLeads.toolbar.importFailed'),
    );
  const shareExport = () =>
    run('export', async () => {
      const { waExportUserLeads } = await gqlRequest(CrmAppExportUserLeadsDocument, { query });
      const shared = await shareBase64File(waExportUserLeads, 'whatsapp-leads.xlsx', XLSX_MIME);
      if (!shared) throw new Error(t('crmApp.listTools.cannotShare'));
    });

  return {
    importFile: () => fireAndForget(pickAndImport(), logs.crmApp, SCOPE, 'import'),
    exportView: () => fireAndForget(shareExport(), logs.crmApp, SCOPE, 'export'),
    importing: busy === 'import',
    exporting: busy === 'export',
    /** What the last import did. */
    imported,
    error,
    clearError,
  };
}

export type LeadFiles = ReturnType<typeof useLeadFiles>;
