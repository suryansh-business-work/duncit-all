import { Skeleton, Stack } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';

/** The round status tiles, then the rounded category tiles. */
const ROWS = ['50%', '24px'] as const;
const TILE_IDS = ['c1', 'c2', 'c3', 'c4', 'c5'] as const;
const CARD_IDS = ['p1', 'p2'] as const;
const SECTION_IDS = ['s1', 's2'] as const;

/** Home's first-load placeholder in the shape of the page: the search row, the
 * stories, the category tiles and two rails of event cards. */
export default function HomeSkeleton() {
  const { t } = useTranslation();
  // One busy region with a name instead of silent grey shapes (4.1.3) — the
  // native HomeSkeleton's useLoadingRegion twin.
  return (
    <Stack data-testid="home-skeleton" role="progressbar" aria-busy aria-label={t('mweb.a11y.loading')} spacing={AIRY.section} sx={{ mx: -AIRY.gutter, px: AIRY.gutter, overflow: 'hidden' }}>
      <Stack spacing={AIRY.title}>
        <Skeleton variant="rounded" height={56} sx={{ borderRadius: 999 }} />
        {ROWS.map((radius) => (
          <Stack key={radius} direction="row" spacing={AIRY.title}>
            {TILE_IDS.map((id) => (
              <Stack key={id} spacing={1} sx={{ alignItems: 'center', flex: '0 0 auto' }}>
                <Skeleton variant="rounded" width={64} height={64} sx={{ borderRadius: radius }} />
                <Skeleton width={48} height={16} />
              </Stack>
            ))}
          </Stack>
        ))}
      </Stack>
      {SECTION_IDS.map((section) => (
        <Stack key={section} spacing={AIRY.title}>
          <Skeleton width="45%" height={24} />
          <Stack direction="row" spacing={AIRY.title}>
            {CARD_IDS.map((id) => (
              <Skeleton key={id} variant="rounded" width={304} height={288} sx={{ borderRadius: `${radii.xs}px`, flex: '0 0 auto' }} />
            ))}
          </Stack>
        </Stack>
      ))}
    </Stack>
  );
}
