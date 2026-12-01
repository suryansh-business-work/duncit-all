import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPostMedia } from '../publish.queries';

const SHOWN = { display: 'block', width: '100%', borderRadius: 1, bgcolor: 'action.hover' } as const;
/** Alone, the whole of it shows; among several, each is a square of the grid. */
const ALONE = { ...SHOWN, maxHeight: 420, objectFit: 'contain' } as const;
const AMONG = { ...SHOWN, aspectRatio: '1', objectFit: 'cover' } as const;

interface ItemProps {
  item: SocialPostMedia;
  label: string;
  sx: typeof ALONE | typeof AMONG;
}

/** One item as it looks, or plays. */
function MediaItem({ item, label, sx }: Readonly<ItemProps>) {
  if (item.type === 'VIDEO') {
    return (
      <Box component="video" src={item.url} controls preload="metadata" aria-label={label} sx={sx} data-testid="social-gallery-video">
        <track kind="captions" />
      </Box>
    );
  }
  return <Box component="img" src={item.url} alt={label} sx={sx} />;
}

/** Every item of a post in its order, large enough to see and to play. */
export default function PostMediaGallery({ media }: Readonly<{ media: readonly SocialPostMedia[] }>) {
  const { t } = useTranslation();
  if (media.length === 0) return null;
  const alone = media.length === 1;
  const numbered = media.map((item, index) => ({ item, n: index + 1 }));
  return (
    <Box
      component="ol"
      aria-label={t('marketing.social.mediaStripLabel')}
      sx={{ display: 'grid', gap: 1, gridTemplateColumns: alone ? '1fr' : 'repeat(auto-fill, minmax(150px, 1fr))', listStyle: 'none', m: 0, p: 0 }}
      data-testid="social-media-gallery"
    >
      {numbered.map(({ item, n }) => (
        <li key={n}>
          <MediaItem item={item} label={t('marketing.postInsights.mediaItem', { vars: { n, total: media.length } })} sx={alone ? ALONE : AMONG} />
        </li>
      ))}
    </Box>
  );
}
