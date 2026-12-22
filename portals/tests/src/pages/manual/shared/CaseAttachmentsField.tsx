import { AttachmentUploadField } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { CASE_IMAGE_FOLDER } from '../case-detail/rich-section/rich-section.types';
import { MANUAL_LIMITS } from './vocabulary';

/** What a case accepts: pictures and screen recordings, nothing else. */
export const CASE_ATTACHMENT_ACCEPT = 'image/*,video/*';

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

/**
 * Upload pictures and videos to a case. Files go straight to the media store
 * (`direct`), so a screen recording is not squeezed through the API body limit,
 * and the size limits are the ones set in Admin > Upload Settings.
 */
export function CaseAttachmentsField({ value, onChange, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <AttachmentUploadField
      value={value}
      onChange={onChange}
      disabled={disabled}
      folder={CASE_IMAGE_FOLDER}
      accept={CASE_ATTACHMENT_ACCEPT}
      max={MANUAL_LIMITS.attachmentsMax}
      strategy="direct"
      previewSize={72}
      label={t('testsManual.attachments.label')}
      buttonLabel={t('testsManual.attachments.add')}
    />
  );
}
