import { Skeleton, Stack } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import { AIRY } from '../../components/ui-standard/layout';

/** The pod page's shape while it loads: cover, title block, the ticket. */
export default function PodDetailsSkeleton() {
  const { t } = useTranslation();
  return (
    <Stack spacing={3} data-testid="pod-details-skeleton" role="progressbar" aria-busy aria-label={t('mweb.a11y.loading')}>
      <Skeleton
        variant="rectangular"
        height={344}
        sx={{ mx: -AIRY.gutter, mt: -2, borderRadius: `0 0 ${radii.xs}px ${radii.xs}px` }}
      />
      <Skeleton width="60%" height={36} />
      <Stack direction="row" spacing={1}>
        <Skeleton variant="rounded" width={80} height={32} sx={{ borderRadius: 999 }} />
        <Skeleton variant="rounded" width={120} height={32} sx={{ borderRadius: 999 }} />
        <Skeleton variant="rounded" width={100} height={32} sx={{ borderRadius: 999 }} />
      </Stack>
      <Skeleton variant="rectangular" height={180} sx={{ borderRadius: '24px' }} />
    </Stack>
  );
}
