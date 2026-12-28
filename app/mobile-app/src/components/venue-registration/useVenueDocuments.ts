import { useState } from 'react';
import type { UseFieldArrayAppend, UseFormReturn } from 'react-hook-form';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { logs } from '@duncit/logs';
import { duplicateDocument, type RegisterVenueValues, type TaxToggle } from '@duncit/forms/schemas';

import { pickVerificationPdf, uploadVerificationDoc } from '@/hooks/verificationDocs';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';

/** Where a venue's documents are filed, as on the web. */
const DOCUMENT_FOLDER = '/venues/docs';

/** Where a picked PDF lands: an existing row, or a new row for a tax id's document type. */
export type DocumentTarget = number | { type: string; toggle: TaxToggle };

const keyOf = (target: DocumentTarget) => (typeof target === 'number' ? target : target.toggle);

/**
 * Picks a PDF from the phone, refuses a file another row already holds, and
 * uploads it. The web twin is useDocumentPicker in `@duncit/venue-registration`.
 */
export function useVenueDocuments(
  form: UseFormReturn<RegisterVenueValues, unknown, RegisterVenueValues>,
  append: UseFieldArrayAppend<RegisterVenueValues, 'documents'>,
) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState<number | TaxToggle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const place = async (target: DocumentTarget, url: string, hash: string) => {
    if (typeof target === 'number') {
      form.setValue(`documents.${target}.url`, url, { shouldDirty: true, shouldValidate: true });
      form.setValue(`documents.${target}.hash`, hash, { shouldDirty: true });
      return;
    }
    append({ type: target.type, url, hash });
    // The switch carries the "document required" error; re-check it now the file is in.
    await form.trigger(target.toggle);
  };

  const pick = async (target: DocumentTarget) => {
    setError(null);
    try {
      const doc = await pickVerificationPdf();
      if (!doc) return;
      const hash = await digestStringAsync(CryptoDigestAlgorithm.SHA256, doc.base64);
      const own = typeof target === 'number' ? target : -1;
      const duplicate = duplicateDocument(form.getValues('documents'), hash, own);
      if (duplicate) {
        setError(
          t('partners.registerVenuePage.duplicateDocumentError', {
            vars: { type: duplicate.type },
          }),
        );
        return;
      }
      setUploading(keyOf(target));
      await place(target, await uploadVerificationDoc(doc, DOCUMENT_FOLDER), hash);
    } catch (e) {
      logs.mobileApp.warn('venueRegistration', 'document', { error: e });
      setError(toErrorMessage(e, t('partners.venueSetup.saveFailed')));
    } finally {
      setUploading(null);
    }
  };

  return { pick, uploading, error };
}
