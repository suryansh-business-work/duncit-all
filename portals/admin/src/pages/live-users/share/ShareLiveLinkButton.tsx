import { useState } from 'react';
import { Tooltip } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DEFAULT_RANGE, type LiveFilterState } from '../liveFilter';
import { useCopyLink } from '../useCopyLink';
import ShareLinkDialog from './ShareLinkDialog';

const ALL_MEMBERS: LiveFilterState = { range: DEFAULT_RANGE, country: null, state: null, location_id: null, platform: null };

/** The link icon in User Management: makes a short link to the live dashboard, opening on every member today. */
export default function ShareLiveLinkButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { copy, feedback } = useCopyLink();
  return (
    <>
      <Tooltip title={t('admin.liveUsers.actions.share')}>
        <DuncitIconButton aria-label={t('admin.liveUsers.actions.share')} onClick={() => setOpen(true)} data-testid="admin-users-share-live">
          <LinkIcon />
        </DuncitIconButton>
      </Tooltip>
      <ShareLinkDialog open={open} onClose={() => setOpen(false)} filter={ALL_MEMBERS} onCopy={copy} />
      {feedback}
    </>
  );
}
