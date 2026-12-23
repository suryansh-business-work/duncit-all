import { Box, Link } from '@mui/material';
import { describeAttachment } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';

interface Props {
  urls: readonly string[];
}

const TILE_SX = { borderRadius: 1, display: 'block', width: '100%' } as const;

/** A case's uploaded files: pictures open full size in a new tab, videos play in place. */
export default function AttachmentGallery({ urls }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box
      component="ul"
      sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', listStyle: 'none', m: 0, p: 0 }}
    >
      {urls.map((url) => {
        const { kind, name } = describeAttachment(url);
        const openLabel = t('testsManual.attachments.open', { vars: { name } });
        let tile = (
          <Link href={url} target="_blank" rel="noopener noreferrer">
            {openLabel}
          </Link>
        );
        if (kind === 'image') {
          tile = (
            <Link href={url} target="_blank" rel="noopener noreferrer" aria-label={openLabel}>
              <Box component="img" src={url} alt={name} loading="lazy" sx={{ ...TILE_SX, maxHeight: 240, objectFit: 'contain' }} />
            </Link>
          );
        } else if (kind === 'video') {
          tile = (
            // eslint-disable-next-line jsx-a11y/media-has-caption -- uploaded evidence; no caption track exists in the data model
            <Box component="video" src={url} controls preload="metadata" aria-label={name} sx={{ ...TILE_SX, maxHeight: 240 }} />
          );
        }
        return (
          <li key={url}>
            {tile}
          </li>
        );
      })}
    </Box>
  );
}
