import { useState } from 'react';
import { Box, ButtonBase, Stack } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  images: readonly string[];
  alt: string;
  onZoom: (index: number) => void;
}

/** The product's photos, edge to edge: one per swipe, with a dot each. Tapping
 * a photo opens the zoom lightbox. */
export default function ProductGallery({ images, alt, onZoom }: Readonly<Props>) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  return (
    <Box sx={{ position: 'relative' }}>
      <Box
        data-testid="product-gallery"
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget;
          setIndex(clientWidth > 0 ? Math.round(scrollLeft / clientWidth) : 0);
        }}
        sx={{
          display: 'flex',
          overflowX: 'auto',
          scrollSnapType: 'x mandatory',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {images.map((url, imageIndex) => (
          <ButtonBase
            key={url}
            data-testid={`product-gallery-slide-${url}`}
            aria-label={t('mweb.common.zoomImage')}
            onClick={() => onZoom(imageIndex)}
            sx={{ flex: '0 0 100%', height: 440, bgcolor: 'action.hover', scrollSnapAlign: 'start', cursor: 'zoom-in' }}
          >
            <Box component="img" src={url} alt={alt} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </ButtonBase>
        ))}
      </Box>
      {images.length > 1 && (
        <Stack
          direction="row"
          spacing={0.75}
          data-testid="product-gallery-dots"
          aria-hidden
          sx={{ position: 'absolute', bottom: 34, left: 0, right: 0, justifyContent: 'center' }}
        >
          {images.map((url, dot) => (
            <Box
              key={url}
              sx={{
                width: dot === index ? 20 : 6,
                height: 6,
                borderRadius: 999,
                bgcolor: 'common.white',
                opacity: dot === index ? 1 : 0.5,
              }}
            />
          ))}
        </Stack>
      )}
    </Box>
  );
}
