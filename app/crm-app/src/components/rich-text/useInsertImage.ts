import { useState } from 'react';
import { logs } from '@duncit/logs';

import { useTranslation } from '@/hooks/useTranslation';
import { pickImages } from '@/screens/lead/tabs/MediaUpload';
import { uploadFile } from '@/services/upload';
import { errorMessage } from '@/utils/errors';

/** Where the portal's editor files the pictures put into rich text. */
const FOLDER = '/rich-text';
const FALLBACK_TYPE = 'image/jpeg';

/**
 * A picture from the phone into the text: it uploads first and goes in second,
 * so a failed upload leaves the text as it was.
 */
export function useInsertImage(onInsert: (src: string, alt: string) => void) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const insert = async () => {
    if (uploading) return;
    setError(null);
    try {
      const [asset] = await pickImages(false);
      if (!asset) return;
      setUploading(true);
      const name = asset.fileName || asset.uri.split('/').pop() || 'image';
      const type = asset.mimeType ?? FALLBACK_TYPE;
      onInsert(await uploadFile({ uri: asset.uri, name, type }, FOLDER), name);
    } catch (err) {
      logs.crmApp.warn('crm-app/useInsertImage', 'insert', {
        error: errorMessage(err, 'upload failed'),
      });
      setError(t('shell.richText.imageFailed'));
    } finally {
      setUploading(false);
    }
  };

  return { insert, uploading, imageError: error, clearImageError: () => setError(null) };
}
