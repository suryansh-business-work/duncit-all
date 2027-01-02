import { useQuery } from '@apollo/client/react';
import {
  Avatar,
  Box,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import PlaceIcon from '@mui/icons-material/Place';
import EventIcon from '@mui/icons-material/Event';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { radii } from '@duncit/auth-tokens';
import { DuncitIconButton } from '@duncit/buttons';
import { PUBLIC_BRAND } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

/** Brand-detail dialog opened by tapping the brand name in the product dialog —
 * logo/cover, tagline, description and stats, fetched on demand (Task B item 1). */
export default function BrandDetailDialog({
  brandId,
  onClose,
}: Readonly<{ brandId: string | null; onClose: () => void }>) {
  const { t } = useTranslation();
  const { data, loading } = useQuery<any>(PUBLIC_BRAND, {
    variables: { id: brandId },
    skip: !brandId,
    fetchPolicy: 'cache-first',
  });
  const brand = data?.publicEcommBrand;
  const location = brand ? [brand.city, brand.state].filter(Boolean).join(', ') : '';

  const brandBody = brand ? (
    <Stack spacing={1.5}>
      {brand.cover_image_url && (
        <Box
          component="img"
          src={brand.cover_image_url}
          alt={brand.brand_name}
          sx={{ width: '100%', height: 128, borderRadius: `${radii.xs}px`, objectFit: 'cover' }}
        />
      )}
      <Stack direction="row" spacing={1.5} sx={{
        alignItems: "center"
      }}>
        <Avatar alt="" src={brand.logo_url || undefined} variant="rounded" sx={{ width: 52, height: 52 }}>
          <StorefrontIcon />
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" component="h3" data-testid="brand-detail-name" sx={{ fontWeight: 600 }} noWrap>
            {brand.brand_name}
          </Typography>
          {brand.tagline && (
            <Typography
              variant="body2"
              noWrap
              sx={{
                color: "text.secondary",
                fontWeight: 700
              }}>
              {brand.tagline}
            </Typography>
          )}
        </Box>
      </Stack>
      {brand.description && (
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            whiteSpace: 'pre-wrap'
          }}>
          {brand.description}
        </Typography>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{
        flexWrap: "wrap"
      }}>
        {location && <Chip size="small" icon={<PlaceIcon />} label={location} />}
        {brand.established_year && (
          <Chip size="small" icon={<EventIcon />} label={`Since ${brand.established_year}`} />
        )}
        <Chip
          size="small"
          data-testid="brand-detail-product-count"
          icon={<Inventory2Icon />}
          label={`${brand.approved_product_count} products`}
        />
      </Stack>
    </Stack>
  ) : (
    <Typography
      variant="body2"
      data-testid="brand-detail-empty"
      sx={{
        color: "text.secondary",
        py: 2
      }}>
      Brand details are unavailable.
    </Typography>
  );

  return (
    <Dialog
      open={Boolean(brandId)}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      data-testid="brand-detail-dialog"
      aria-labelledby="brand-detail-dialog-title"
    >
      <DialogTitle id="brand-detail-dialog-title-row" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
        <span id="brand-detail-dialog-title">Brand</span>
        <DuncitIconButton
          aria-label={t('mweb.common.close')}
          onClick={onClose}
          size="small"
          data-testid="brand-detail-close"
        >
          <CloseIcon />
        </DuncitIconButton>
      </DialogTitle>
      <DialogContent>
        {loading && !brand ? (
          <Stack
            data-testid="brand-detail-loading"
            sx={{
              alignItems: "center",
              py: 4
            }}>
            <CircularProgress aria-label={t('mweb.a11y.loading')} size={26} />
          </Stack>
        ) : (
          brandBody
        )}
      </DialogContent>
    </Dialog>
  );
}
