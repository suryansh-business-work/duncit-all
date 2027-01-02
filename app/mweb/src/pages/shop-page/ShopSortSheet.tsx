import { Box, Drawer, List, ListItemButton, ListItemText, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { spacing } from '@duncit/auth-tokens';
import { RADIUS } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { SHOP_SORT_OPTIONS, type ShopSort } from './queries';

interface Props {
  open: boolean;
  sort: ShopSort;
  onPick: (sort: ShopSort) => void;
  onClose: () => void;
}

/** The "Sort by" bottom sheet: one choice, picked and closed. */
export default function ShopSortSheet({ open, sort, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          'aria-label': t('mweb.shop.sortBy'),
          sx: { borderTopLeftRadius: RADIUS.dialog, borderTopRightRadius: RADIUS.dialog },
        },
      }}
    >
      <Box data-testid="shop-sort-sheet" sx={{ pb: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}>
        <Box aria-hidden sx={{ width: 40, height: 4, borderRadius: 999, bgcolor: 'divider', mx: 'auto', mt: 1.25 }} />
        <Typography component="h2" sx={{ px: `${spacing.screen}px`, pt: 2, pb: 1, fontSize: 18, fontWeight: 700 }}>
          {t('mweb.shop.sortBy')}
        </Typography>
        <List disablePadding>
          {SHOP_SORT_OPTIONS.map((option) => {
            const selected = option.value === sort;
            return (
              <ListItemButton
                key={option.value}
                data-testid={`shop-sort-${option.value}`}
                aria-current={selected}
                onClick={() => {
                  onPick(option.value);
                  onClose();
                }}
                sx={{ minHeight: 52, px: `${spacing.screen}px` }}
              >
                <ListItemText
                  primary={t(option.labelKey)}
                  slotProps={{ primary: { sx: { fontWeight: selected ? 700 : 500 } } }}
                />
                {selected && <CheckRoundedIcon sx={{ color: 'primary.main' }} />}
              </ListItemButton>
            );
          })}
        </List>
      </Box>
    </Drawer>
  );
}
