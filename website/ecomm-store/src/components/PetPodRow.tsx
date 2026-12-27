import { Box, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';

import { mwebUrl } from '../config/env';
import type { StorePetPod } from '../graphql/pods';
import { useMoney } from '../lib/money';
import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';
import { StoreImage } from './StoreImage';

interface PetPodRowProps {
  pod: StorePetPod;
  /** The pet pods page's own list: a large photo, the description and what is included. */
  full?: boolean;
}

const COMPACT_SX = {
  gridTemplateColumns: { xs: 'minmax(0, 2fr) minmax(0, 3fr)', md: '200px minmax(0, 1fr) auto' },
  columnGap: { xs: '16px', md: '28px' },
  rowGap: '8px',
  alignItems: { xs: 'start', md: 'center' },
  py: { xs: '18px', md: '22px' },
  borderTop: `1px solid ${T.border}`,
} as const;

const FULL_SX = {
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 2fr) minmax(0, 3fr)', md: '400px minmax(0, 1fr) auto' },
  columnGap: { xs: '24px', md: '48px' },
  rowGap: '18px',
  alignItems: 'center',
  pt: { xs: 0, md: '36px' },
  pb: '36px',
  borderTop: { xs: 0, md: `1px solid ${T.border}` },
} as const;

/** What its button does: book a seat, or only look when it is sold out or over. */
function actionOf(pod: Pick<StorePetPod, 'ended' | 'sold_out'>) {
  if (pod.ended) return { label: 'ecommStore.pods.see', named: 'ecommStore.pods.seeNamed' };
  if (pod.sold_out) return { label: 'ecommStore.pods.soldOut', named: 'ecommStore.pods.viewNamed' };
  return { label: 'ecommStore.pods.book', named: 'ecommStore.pods.bookNamed' };
}

/** One pet pod: photo, name, when and where, the price and a button to its page on Duncit. */
export function PetPodRow({ pod, full = false }: Readonly<PetPodRowProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  // A pod starts at its venue's time, wherever the page is drawn or read.
  const { formatDate, formatTime } = useDateFormat({ timeZoneAware: true });
  const starts = formatTime(pod.starts_at);
  const time = pod.ends_at ? t('ecommStore.pods.timeRange', { vars: { from: starts, to: formatTime(pod.ends_at) } }) : starts;
  const priceWords = pod.price > 0 ? money(pod.price) : t('ecommStore.pods.free');
  const action = actionOf(pod);
  const photo = full ? { width: 400, height: 260 } : { width: 200, height: 140 };
  return (
    <Box component="article" sx={{ display: 'grid', ...(full ? FULL_SX : COMPACT_SX) }}>
      <StoreImage
        src={pod.image_url}
        alt=""
        {...photo}
        sx={{ borderRadius: `${full ? T.radius.card : T.radius.control}px`, bgcolor: T.brandTint, aspectRatio: 'auto', height: 'auto', maxHeight: 360, gridRow: { xs: full ? 'auto' : '1 / 3', sm: '1 / 3', md: 'auto' } }}
      />
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h3" component={full ? 'h2' : 'h3'} sx={{ mb: { xs: '4px', md: '8px' }, fontSize: full ? { xs: '1.75rem', md: '2.25rem' } : { xs: '1.25rem', md: '1.625rem' } }}>
          {pod.title}
        </Typography>
        <Typography color="text.secondary">
          <Box component="span" sx={{ fontWeight: 600, color: T.ink }}>
            {formatDate(pod.starts_at)}
          </Box>
          {`, ${time}`}
        </Typography>
        <Typography color="text.secondary">{pod.place}</Typography>
        {full && pod.description ? <Typography sx={{ mt: '16px', maxWidth: '32em' }}>{pod.description}</Typography> : null}
        {full && pod.perks.length > 0 ? <Typography sx={{ mt: '12px', color: T.muted, fontSize: '0.9375rem' }}>{pod.perks.join(', ')}</Typography> : null}
      </Box>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          gap: { xs: '20px', md: full ? '14px' : '20px' },
          flexDirection: { md: full ? 'column' : 'row' },
          ...(full ? { alignItems: { md: 'flex-end' } } : {}),
          gridColumn: { xs: full ? 1 : 2, sm: 2, md: 'auto' },
          justifyContent: 'space-between',
        }}
      >
        <Typography sx={pod.ended ? { color: T.muted } : { fontWeight: 600, lineHeight: 1.2, fontSize: full ? '1.75rem' : '1.3125rem' }}>{pod.ended ? t('ecommStore.pods.ended') : priceWords}</Typography>
        <DuncitButton
          variant={pod.ended ? 'outlined' : 'contained'}
          size="large"
          href={`${mwebUrl()}/club/${encodeURIComponent(pod.club_slug)}/pod/${encodeURIComponent(pod.pod_slug)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t(action.named, { vars: { name: pod.title } })}
        >
          {t(action.label)}
        </DuncitButton>
      </Stack>
    </Box>
  );
}
