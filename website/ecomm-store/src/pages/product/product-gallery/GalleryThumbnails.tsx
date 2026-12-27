import { useRef, type KeyboardEvent } from 'react';
import { ButtonBase, Stack } from '@mui/material';

import { StoreImage } from '../../../components/StoreImage';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T, tintAt } from '../../../theme/tokens';

interface GalleryThumbnailsProps {
  images: string[];
  index: number;
  /** The id of photo n's slide, which its tab controls. */
  slideId: (n: number) => string;
  onSelect: (n: number) => void;
}

/** The photo a key moves to (possibly one past either end), or null for any other key. */
function keyTarget(key: string, index: number, total: number): number | null {
  if (key === 'ArrowRight') return index + 1;
  if (key === 'ArrowLeft') return index - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
}

/**
 * The photo picker: one tab per photo (the APG tabbed carousel). Left / Right
 * move and show at once, wrapping at the ends; Home / End jump to the first and
 * last; only the current tab sits in the Tab order.
 */
export function GalleryThumbnails({ images, index, slideId, onSelect }: Readonly<GalleryThumbnailsProps>) {
  const { t } = useStoreT();
  const listRef = useRef<HTMLDivElement>(null);
  const total = images.length;
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = keyTarget(event.key, index, total);
    if (target === null) return;
    event.preventDefault();
    const wrapped = (target + total) % total;
    onSelect(wrapped);
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[wrapped]?.focus();
  };
  return (
    <Stack
      ref={listRef}
      direction="row"
      spacing="12px"
      role="tablist"
      aria-label={t('ecommStore.product.photoPicker')}
      data-testid="product-gallery-thumbnails"
      sx={{ overflowX: 'auto', maxWidth: '100%', p: '4px' }}
    >
      {images.map((src, n) => {
        const selected = n === index;
        return (
          <ButtonBase
            key={src}
            role="tab"
            aria-selected={selected}
            aria-controls={slideId(n)}
            aria-label={t('ecommStore.product.showImage', { vars: { n: n + 1, total } })}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(n)}
            onKeyDown={onKeyDown}
            data-testid="product-gallery-thumbnail"
            sx={{
              flexShrink: 0,
              width: { xs: 64, md: 96 },
              height: { xs: 64, md: 96 },
              overflow: 'hidden',
              borderRadius: `${T.radius.control}px`,
              bgcolor: tintAt(0),
              outline: selected ? `2px solid ${T.ink}` : 'none',
              outlineOffset: '2px',
            }}
          >
            <StoreImage src={src} alt="" width={96} height={96} />
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
