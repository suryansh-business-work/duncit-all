import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { nearbyPdfProblem } from '@duncit/utils';

import { readFileBase64 } from '@/features/leads-list/readFileBase64';
import { CrmAppReadNearbyPdfDocument } from '@/graphql/strategicNearby';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import type { NearbyPdf } from './nearbyTypes';

/** Picks a PDF and asks the server who in it Duncit already has. Nothing is saved from it. */
export function useNearbyPdf(anchorId: string) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [pdf, setPdf] = useState<NearbyPdf | null>(null);
  // Counted up with every file read, so ticks made on one are not carried to the next.
  const [reads, setReads] = useState(0);

  const choose = async () => {
    setProblem('');
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      const file = picked.canceled ? undefined : picked.assets[0];
      if (!file) return;
      const { uri, name, mimeType = '', size = 0 } = file;
      const wrong = nearbyPdfProblem(t, { name, type: mimeType, size });
      if (wrong) {
        setProblem(wrong);
        return;
      }
      setBusy(true);
      const base64 = await readFileBase64(uri);
      const variables = { anchor_id: anchorId, base64 };
      setPdf((await gqlRequest(CrmAppReadNearbyPdfDocument, variables)).readStrategicNearbyPdf);
      setReads((count) => count + 1);
    } catch (error) {
      setProblem(errorMessage(error, t('crmApp.common.loadFailed')));
    } finally {
      setBusy(false);
    }
  };

  return { busy, problem, pdf, reads, choose };
}
