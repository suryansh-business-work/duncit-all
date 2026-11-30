import { useEffect, useState } from 'react';
import { useWatch, type Control } from 'react-hook-form';
import { useSettledQuery } from '../../wizard/useSettledQuery';
import { toPreviewInput, type EmailCampaignValues } from '../email-campaign-form/email-campaign.types';
import { PREVIEW_EMAIL_CAMPAIGN, type EmailCampaignPreview } from '../queries';

/** Rendering is the server's: a round trip per pause, not per key. */
const SETTLE_MS = 500;

/** The email as it would be read, a moment behind what is typed. The last one stays on screen while the next is made. */
export function useEmailPreview(control: Control<EmailCampaignValues>) {
  const [subject, preheader, reply_to, editor, mjml, rich, text] = useWatch({
    control,
    name: ['subject', 'preheader', 'reply_to', 'editor', 'mjml', 'rich', 'text'],
  });
  const input = toPreviewInput({ subject, preheader, reply_to, editor, mjml, rich, text });
  const { data, error, loading } = useSettledQuery<{ previewEmailCampaign: EmailCampaignPreview }>(
    PREVIEW_EMAIL_CAMPAIGN,
    input.body.trim() ? { input } : null,
    SETTLE_MS,
  );
  const [preview, setPreview] = useState<EmailCampaignPreview | null>(null);
  const answered = data?.previewEmailCampaign;
  useEffect(() => {
    if (answered) setPreview(answered);
  }, [answered]);

  return { input, preview: input.body.trim() ? preview : null, loading, error };
}

export type EmailPreview = ReturnType<typeof useEmailPreview>;
