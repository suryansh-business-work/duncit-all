import { Box, Chip, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import type { PodMediaLabels } from '@duncit/utils';
import type { PodMediaBoardItem } from './queries';

interface Props {
  items: readonly PodMediaBoardItem[];
  labels: PodMediaLabels;
  /** Omitted on a read-only strip — the Complete dialog shows, it does not edit. */
  onRemove?: (url: string) => void;
  busy?: boolean;
}

/**
 * What is on the pod, as a grid of what it looks like.
 *
 * Each tile says who added it, because a host looking at forty photos after an
 * evening is deciding whose to keep — and because a guest has to be able to
 * find their own to take it back down.
 */
export default function PodMediaGrid({ items, labels, onRemove, busy = false }: Readonly<Props>) {
  if (items.length === 0) {
    return (
      <Typography variant="body2" data-testid="pod-media-empty" sx={{ color: 'text.secondary' }}>
        {labels.empty}
      </Typography>
    );
  }

  return (
    <Box
      data-testid="pod-media-grid"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' },
        gap: 1,
      }}
    >
      {items.map((item) => (
        <Stack key={item.url} spacing={0.5} data-testid={`pod-media-item-${item.url}`}>
          <Box sx={{ position: 'relative', borderRadius: `${radii.xs}px`, overflow: 'hidden', bgcolor: 'action.hover' }}>
            {item.type === 'VIDEO' ? (
              // eslint-disable-next-line jsx-a11y/media-has-caption -- user-uploaded media; no caption track exists in the data model
              <Box
                component="video"
                src={item.url}
                controls
                preload="metadata"
                sx={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <Box
                component="img"
                src={item.url}
                alt={labels.uploadedBy(item.uploaded_by_name)}
                loading="lazy"
                sx={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }}
              />
            )}
            <Chip
              size="small"
              label={item.source === 'HOST' ? labels.byHost : labels.byGuest}
              sx={{ position: 'absolute', top: 8, left: 8, bgcolor: 'background.paper', color: 'primary.main', fontWeight: 700 }}
            />
          </Box>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0, minHeight: 44 }}>
            <Typography variant="caption" noWrap sx={{ color: 'text.secondary', minWidth: 0, flex: 1 }}>
              {labels.uploadedBy(item.uploaded_by_name)}
            </Typography>
            {onRemove && item.can_remove && (
              <DuncitButton
                size="small"
                color="error"
                disabled={busy}
                onClick={() => onRemove(item.url)}
                data-testid={`pod-media-remove-${item.url}`}
                sx={{ minWidth: 0, minHeight: 44, fontWeight: 700 }}
              >
                {labels.remove}
              </DuncitButton>
            )}
          </Stack>
        </Stack>
      ))}
    </Box>
  );
}
