import { useState } from 'react';
import type { CrmAiLeadEntity } from '@duncit/utils';

import { CrmAppExcelExportDocument, CrmAppExcelTemplateDocument } from '@/graphql/leadLists';
import type { Translate } from '@/i18n/fallback';
import { shareBase64File, XLSX_MIME } from '@/services/files';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

/** The blank spreadsheet to fill in, or every lead of the kind. */
export type ExcelFile = 'template' | 'export';

async function readFile(which: ExcelFile, entity: CrmAiLeadEntity) {
  if (which === 'template')
    return (await gqlRequest(CrmAppExcelTemplateDocument, { entity })).crmExcelTemplate;
  return (await gqlRequest(CrmAppExcelExportDocument, { entity })).crmExcelExport;
}

/**
 * The venue and host lists' Excel files (the portal's Template and Export
 * buttons): the server writes the file, the phone's share sheet takes it.
 */
export function useExcelFiles(entity: CrmAiLeadEntity | null, t: Translate) {
  const [busy, setBusy] = useState<ExcelFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const share = async (which: ExcelFile) => {
    // One file at a time: a second tap while the server writes the first does nothing.
    if (!entity || busy) return;
    setBusy(which);
    setError(null);
    try {
      const file = await readFile(which, entity);
      const shared = await shareBase64File(file.content_base64, file.filename, XLSX_MIME);
      if (!shared) setError(t('crmApp.listTools.cannotShare'));
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.loadFailed')));
    } finally {
      setBusy(null);
    }
  };

  return { busy, error, share };
}
