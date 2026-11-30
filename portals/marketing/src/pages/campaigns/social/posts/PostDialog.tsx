import { useId } from 'react';
import { Dialog, DialogContent, DialogTitle, useMediaQuery } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { useTranslation } from '@duncit/app-settings';
import CampaignPostForm, { type CampaignPostFormProps } from '../campaign-post-form';

interface Props extends CampaignPostFormProps {
  /** Its place among them, from 1; none for a new one. */
  n: number | null;
}

/** A post of a campaign, opened to be written. */
export default function PostDialog({ n, onCancel, ...form }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));

  return (
    <Dialog open onClose={onCancel} fullWidth maxWidth="md" fullScreen={fullScreen} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{n === null ? t('marketing.social.createPost') : t('marketing.campaigns.social.posts.editOf', { vars: { n } })}</DialogTitle>
      <DialogContent>
        <CampaignPostForm {...form} onCancel={onCancel} />
      </DialogContent>
    </Dialog>
  );
}
