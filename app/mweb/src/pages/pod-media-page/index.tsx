import { useMemo } from 'react';
import { useParams } from 'react-router';
import { Stack } from '@mui/material';
import { mwebPodMediaLabels } from '@duncit/utils';
import { PodMediaView } from '@duncit/host-pod-actions';
import HostPodActionsBridge from '../host-manage-page/HostPodActionsBridge';
import PageBackHeader from '../pod-pending-page/PageBackHeader';
import { useEntityPageMeta } from '../../app/pageMeta';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Host Studio > Your Pods > ⋮ > Upload Pod Media — and the page a guest lands
 * on when they follow the link the host sent them.
 *
 * ONE page for both, because they do the same thing: add what the evening
 * looked like. The server decides in what capacity each of them arrived, so
 * the host also gets the card that hands the link out, and anyone the link
 * reached who was not marked present is told so instead of being shown a
 * picker whose write would be refused.
 *
 * Everything below the header is `@duncit/host-pod-actions`' shared view, so
 * the Partners console cannot drift from it (rule 40).
 */
function PodMediaBody({ podId }: Readonly<{ podId: string }>) {
  const { t } = useTranslation();
  const labels = useMemo(() => mwebPodMediaLabels(t), [t]);
  useEntityPageMeta(labels.pageTitle);

  return (
    <Stack data-testid="pod-media-page" spacing={2.5} sx={{ pb: 4, ...RISE_CHILDREN_SX }}>
      <PageBackHeader title={labels.pageTitle} backLabel={labels.back} />

      <PodMediaView podId={podId} />
    </Stack>
  );
}

export default function PodMediaPage() {
  const { podId = '' } = useParams();
  // The view renders the surface's own media picker, so it needs the same
  // per-surface config the Host Studio list supplies.
  return (
    <HostPodActionsBridge>
      <PodMediaBody podId={podId} />
    </HostPodActionsBridge>
  );
}
