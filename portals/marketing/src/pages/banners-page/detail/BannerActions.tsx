import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Link, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import EditIcon from '@mui/icons-material/Edit';
import SendIcon from '@mui/icons-material/Send';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { useConfirmedDelete, type DeleteCopy } from '../../media-library-page/useConfirmedDelete';
import { DELETE_POD_BANNER, type PodBanner } from '../queries';
import EditBannerDialog from './EditBannerDialog';
import PostBannerDialog from './PostBannerDialog';

const DELETE_COPY: DeleteCopy = {
  title: 'marketing.banners.deleteTitle',
  message: 'marketing.banners.deleteMessage',
  confirm: 'marketing.banners.delete',
  done: 'marketing.banners.deleted',
};

interface Props {
  banner: PodBanner;
  canEdit: boolean;
}

/** Download the banner; for editors also post it, change a template banner's choices, or delete it. */
export default function BannerActions({ banner, canEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [posting, setPosting] = useState(false);
  const { destroy, deleting } = useConfirmedDelete(DELETE_POD_BANNER, DELETE_COPY, () => navigate('/studio/banners'));

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }} data-testid="banner-actions">
      <Link
        href={banner.image_url}
        download
        target="_blank"
        rel="noopener noreferrer"
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mr: 1 }}
        data-testid="banner-download"
      >
        <DownloadIcon fontSize="small" aria-hidden />
        {t('marketing.banners.download')}
      </Link>
      {canEdit && (
        <>
          <DuncitButton variant="contained" startIcon={<SendIcon />} onClick={() => setPosting(true)} data-testid="banner-post">
            {t('marketing.banners.post')}
          </DuncitButton>
          {banner.engine === 'TEMPLATE' && (
            <DuncitButton variant="outlined" startIcon={<EditIcon />} onClick={() => setEditing(true)} data-testid="banner-edit">
              {t('marketing.banners.edit')}
            </DuncitButton>
          )}
          <DuncitButton
            variant="outlined"
            color="error"
            startIcon={<DeleteOutlinedIcon />}
            disabled={deleting}
            onClick={() => fireAndForget(destroy(banner), logs.portal.marketing, 'banners', 'deletePodBanner')}
            data-testid="banner-delete"
          >
            {t('marketing.banners.delete')}
          </DuncitButton>
          {banner.engine === 'TEMPLATE' && <EditBannerDialog open={editing} banner={banner} onClose={() => setEditing(false)} />}
          {posting && <PostBannerDialog imageUrl={banner.image_url} onClose={() => setPosting(false)} />}
        </>
      )}
    </Stack>
  );
}
