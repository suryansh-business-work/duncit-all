import { Avatar, Box, ButtonBase, IconButton, Stack, Typography } from '@mui/material';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import { useTranslation } from '../../i18n/useTranslation';
import { BrandIntegrationChips, BrandStatusChips } from './BrandChips';
import type { BrandListRow, DeletionRequestRow } from './queries';

interface Props {
  brand: BrandListRow;
  request: DeletionRequestRow | null;
  onOpen: () => void;
  onMenu: (anchor: HTMLElement) => void;
}

/** One brand: logo, name, tagline, chips, completion and the row menu. Native twin: BrandRow. */
export default function BrandRow({ brand, request, onOpen, onMenu }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = brand.brand_name || t('partners.ecommBrandPage.untitledBrand');
  return (
    <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1.25, px: 2, py: 1.5 }}>
      <ButtonBase
        onClick={onOpen}
        aria-label={name}
        data-testid={`brand-row-${brand.id}`}
        sx={{ flex: 1, minWidth: 0, gap: 1.25, justifyContent: 'flex-start', alignItems: 'flex-start', textAlign: 'left', borderRadius: 1 }}
      >
        <Avatar variant="rounded" src={brand.logo_url ?? undefined} alt="" sx={{ width: 40, height: 40, fontWeight: 700 }}>
          {name.charAt(0).toUpperCase()}
        </Avatar>
        <Stack spacing={0.75} sx={{ flex: 1, minWidth: 0 }}>
          <Box>
            <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>{name}</Typography>
            <Typography variant="caption" noWrap component="p" sx={{ color: 'text.secondary' }}>{brand.tagline || '—'}</Typography>
          </Box>
          <BrandStatusChips brand={brand} request={request} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('partners.ecommBrandPage.colCompletion')}: {brand.completion?.percent ?? 0}%
          </Typography>
          <BrandIntegrationChips brand={brand} />
        </Stack>
      </ButtonBase>
      <IconButton
        size="small"
        aria-label={t('partners.ecommBrandPage.rowMenu', { vars: { brand: name } })}
        aria-haspopup="menu"
        onClick={(e) => onMenu(e.currentTarget)}
        data-testid={`brand-menu-${brand.id}`}
      >
        <MoreVertRoundedIcon />
      </IconButton>
    </Stack>
  );
}
