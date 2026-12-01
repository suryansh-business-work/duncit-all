import { useState } from 'react';
import { logs } from '@duncit/logs';

import { pickMedia, type PickedMedia } from '@/features/email-templates/pickMedia';
import { CrmAppUploadCapsDocument } from '@/graphql/comms';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { errorMessage } from '@/utils/errors';
import { inSequence } from '@/utils/inSequence';

interface Options {
  /** The ImageKit folder the portal files this kind of upload in. */
  folder: string;
  media: 'image' | 'video';
  multiple: boolean;
}

/** A lead's files obey the portals' Upload Settings, whichever of the two they are uploaded from. */
const SURFACE = 'PORTALS';
const MB = 1024 * 1024;
/** What the server reads a file as when the picker does not say (the portal's own fallbacks). */
const FALLBACK_TYPE = { image: 'image/png', video: 'video/mp4' } as const;

/** The largest file allowed, in MB; null when the rules cannot be read (the server still applies them). */
async function capMb(media: Options['media']): Promise<number | null> {
  try {
    const { uploadSettings } = await gqlRequest(CrmAppUploadCapsDocument, { surface: SURFACE });
    return media === 'video' ? uploadSettings.max_video_mb : uploadSettings.max_image_mb;
  } catch (error) {
    logs.crmApp.warn('crm-app/leadEditor', 'uploadCaps', { error });
    return null;
  }
}

/**
 * Pick pictures or videos from the phone and upload them as the portal's lead
 * forms do: a file over the admin's cap is refused by name, the rest are sent
 * one by one, and one that fails does not stop the others.
 */
export function useLeadUpload({ folder, media, multiple }: Options) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooLarge = (name: string, max: number) =>
    multiple
      ? t('crm.forms.mediaTooLarge', { vars: { name, max } })
      : t('crm.emailTemplates.maxSizeCompressAndTryAgain', { vars: { max } });

  const uploadAll = async (files: readonly PickedMedia[]): Promise<string[]> => {
    const max = files.length > 0 ? await capMb(media) : null;
    const urls: string[] = [];
    const problems: string[] = [];
    await inSequence(files, async (file) => {
      if (max !== null && (file.sizeBytes ?? 0) > max * MB) {
        problems.push(tooLarge(file.name, max));
        return;
      }
      try {
        const type = file.mimeType || FALLBACK_TYPE[media];
        const picked = { uri: file.uri, name: file.name, type };
        urls.push(await uploadFile(picked, folder, { surface: SURFACE }));
      } catch (err) {
        problems.push(`${file.name}: ${errorMessage(err, t('crmApp.common.saveFailed'))}`);
      }
    });
    setError(problems.join('\n') || null);
    return urls;
  };

  /** Pick and upload; the stored URLs, none when the person backs out. */
  const upload = async (): Promise<string[]> => {
    setError(null);
    setBusy(true);
    try {
      return await uploadAll(await pickMedia({ multiple, videos: media === 'video' && 'only' }));
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.loadFailed')));
      return [];
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, upload };
}
