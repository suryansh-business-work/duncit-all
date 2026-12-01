import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';

import { jobStarted } from '@/features/background-jobs/jobsStore';
import { readFileBase64 } from '@/features/leads-list/readFileBase64';
import { EXCEL_TYPES } from '@/features/leads-list/useExcelImport';
import { CrmAppVerifyEmailsBulkDocument } from '@/graphql/emailVerification';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

/**
 * Check every address in a picked CSV or Excel file: the file goes to the
 * server, which works through it as a background job. `started` is how many
 * addresses the last one found.
 */
export function useBulkCheck() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState<number | null>(null);

  const pickFile = async () => {
    if (busy) return;
    setError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: EXCEL_TYPES,
        copyToCacheDirectory: true,
      });
      const asset = picked.canceled ? undefined : picked.assets?.[0];
      if (!asset) return;
      setBusy(true);
      setStarted(null);
      const { crmVerifyEmailsBulk: job } = await gqlRequest(CrmAppVerifyEmailsBulkDocument, {
        content_base64: await readFileBase64(asset.uri),
        filename: asset.name,
      });
      setStarted(job.total);
      await jobStarted(job.id);
    } catch (err) {
      setError(errorMessage(err, t('crmApp.emailVerifier.bulkFailed')));
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, started, pickFile };
}
