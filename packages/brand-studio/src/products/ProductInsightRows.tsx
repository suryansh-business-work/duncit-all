import { useState } from 'react';
import { Card, Dialog, DialogContent, DialogTitle, List, ListItemButton, ListItemIcon, ListItemText, Stack } from '@mui/material';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RateReviewRoundedIcon from '@mui/icons-material/RateReviewRounded';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '@duncit/app-settings';
import { DuncitIconButton } from '@duncit/buttons';
import ProductAnalyticsPanel from './ProductAnalyticsPanel';
import ProductReviewsPanel from './ProductReviewsPanel';

const ROWS = [
  {
    id: 'analytics',
    Icon: BarChartRoundedIcon,
    title: 'partners.listProductsPage.analytics',
    hint: 'partners.listProductsPage.analyticsHint',
    Panel: ProductAnalyticsPanel,
  },
  {
    id: 'reviews',
    Icon: RateReviewRoundedIcon,
    title: 'partners.listProductsPage.ratingsAndReviews',
    hint: null,
    Panel: ProductReviewsPanel,
  },
] as const;

/** Analytics and Ratings & reviews as two rows, each opening its own dialog, as the member app draws them. */
export default function ProductInsightRows({ productId }: Readonly<{ productId: string }>) {
  const { t } = useTranslation();
  const [openId, setOpenId] = useState<(typeof ROWS)[number]['id'] | null>(null);
  const open = ROWS.find((row) => row.id === openId);
  return (
    <>
      <Card sx={{ borderRadius: `${radii.xl}px` }}>
        <List disablePadding>
          {ROWS.map(({ id, Icon, title, hint }, index) => (
            <ListItemButton key={id} divider={index < ROWS.length - 1} aria-haspopup="dialog" onClick={() => setOpenId(id)} sx={{ minHeight: 56 }}>
              <ListItemIcon>
                <Icon color="primary" />
              </ListItemIcon>
              <ListItemText primary={t(title)} secondary={hint ? t(hint) : undefined} />
              <ChevronRightRoundedIcon />
            </ListItemButton>
          ))}
        </List>
      </Card>
      {open ? (
        <Dialog open fullWidth maxWidth="sm" onClose={() => setOpenId(null)} aria-labelledby="product-insight-title">
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
            <DialogTitle id="product-insight-title">{t(open.title)}</DialogTitle>
            <DuncitIconButton aria-label={t('shell.common.close')} onClick={() => setOpenId(null)}>
              <CloseRoundedIcon />
            </DuncitIconButton>
          </Stack>
          <DialogContent>
            <open.Panel productId={productId} inSheet />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
