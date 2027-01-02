import { Box, ButtonBase, IconButton, LinearProgress, Stack, Typography } from '@mui/material';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import BrandAvatar from '../brand-studio-shared/BrandAvatar';
import { BrandIntegrationChips, BrandStatusChips } from './BrandChips';
import type { BrandListRow, DeletionRequestRow } from './queries';

interface Props {
  brand: BrandListRow;
  request: DeletionRequestRow | null;
  onOpen: () => void;
  onMenu: () => void;
}

/** One brand: logo, name and tagline beside the row menu, then chips, completion
 * and integrations across the card. Native twin: BrandRow. */
export default function BrandRow({ brand, request, onOpen, onMenu }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = brand.brand_name || t('partners.ecommBrandPage.untitledBrand');
  const percent = brand.completion?.percent ?? 0;
  return (
    <Box sx={{ position: 'relative' }}>
      <ButtonBase
        onClick={onOpen}
        aria-label={name}
        data-testid={`brand-row-${brand.id}`}
        sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 1.5, p: 2, textAlign: 'left', borderRadius: 1 }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', pr: 5 }}>
          <BrandAvatar name={name} logoUrl={brand.logo_url} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>{name}</Typography>
            <Typography variant="caption" noWrap component="p" sx={{ color: 'text.secondary' }}>{brand.tagline || '—'}</Typography>
          </Box>
        </Stack>
        <BrandStatusChips brand={brand} request={request} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('partners.ecommBrandPage.colCompletion')}: {percent}%
        </Typography>
        <LinearProgress variant="determinate" value={percent} aria-label={t('partners.ecommBrandPage.colCompletion')} sx={{ height: 6, borderRadius: `${radii.pill}px` }} />
        <BrandIntegrationChips brand={brand} />
      </ButtonBase>
      <IconButton
        size="small"
        aria-label={t('partners.ecommBrandPage.rowMenu', { vars: { brand: name } })}
        aria-haspopup="dialog"
        onClick={onMenu}
        data-testid={`brand-menu-${brand.id}`}
        sx={{ position: 'absolute', top: 16, right: 8 }}
      >
        <MoreVertRoundedIcon />
      </IconButton>
    </Box>
  );
}
