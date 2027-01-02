import { Skeleton, Stack } from '@mui/material';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import { PublishPageCard } from '@duncit/public-page';
import EmptyState from '../../components/EmptyState';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { useUserInfo } from '../../user-info/useUserInfo';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Host Options → Publish Your Host Page: the host's public page, link, QR code
 * and poster — the same Publish card Host Studio shows, on its own page. A
 * host page is always the signed-in host's own, so it needs no picker.
 */
export default function HostPublishPage() {
  const { t } = useTranslation();
  const { me, loading } = useUserInfo();
  const isHost = (me?.roles ?? []).includes('HOST');

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%', ...RISE_CHILDREN_SX }} data-testid="host-publish-page">
      <StudioPageHeader icon={<PublicRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.publishHost')} />
      {loading && <Skeleton variant="rounded" height={200} data-testid="host-publish-loading" />}
      {!loading && isHost && <PublishPageCard kind="HOST" title={me?.full_name ?? ''} />}
      {!loading && !isHost && (
        <EmptyState testId="host-publish-not-host" icon={<QrCode2Icon />} title={t('publicPage.card.notHost')} />
      )}
    </Stack>
  );
}
