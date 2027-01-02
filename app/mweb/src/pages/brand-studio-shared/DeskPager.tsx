import { useState } from 'react';
import { List, ListItemButton, ListItemText, Stack } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { DuncitButton } from '@duncit/buttons';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  testId: string;
}

/** Previous / "Page 2 of 5" / Next under a Brand Studio list — nothing for a
 * single page. The middle label opens a sheet to jump to any page. Native twin:
 * brand-studio/DeskPager. */
export default function DeskPager({ page, pages, onPage, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (pages <= 1) return null;
  const current = Math.min(page, pages);
  const pageOf = (of: number) => t('mweb.brandOrders.pageOf', { vars: { page: of, pages } });
  const numbers = Array.from({ length: pages }, (_, index) => index + 1);
  return (
    <Stack data-testid={testId} direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <DuncitButton variant="text" size="small" disabled={current <= 1} onClick={() => onPage(current - 1)} data-testid={`${testId}-prev`}>
        {t('mweb.brandOrders.previousPage')}
      </DuncitButton>
      <DuncitButton
        variant="text"
        color="inherit"
        size="small"
        aria-haspopup="dialog"
        endIcon={<ExpandMoreRoundedIcon />}
        onClick={() => setOpen(true)}
        data-testid={`${testId}-page-of`}
        sx={{ fontWeight: 700 }}
      >
        {pageOf(current)}
      </DuncitButton>
      <DuncitButton variant="text" size="small" disabled={current >= pages} onClick={() => onPage(current + 1)} data-testid={`${testId}-next`}>
        {t('mweb.brandOrders.nextPage')}
      </DuncitButton>
      <ResponsiveDialog testId={`${testId}-sheet`} open={open} onClose={() => setOpen(false)} title={pageOf(current)} bottomSheetOnly>
        <List disablePadding>
          {numbers.map((number) => (
            <ListItemButton
              key={number}
              data-testid={`${testId}-page-${number}`}
              aria-current={number === current ? 'page' : undefined}
              divider
              onClick={() => {
                setOpen(false);
                onPage(number);
              }}
              sx={{ minHeight: 52, px: 0 }}
            >
              <ListItemText primary={pageOf(number)} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
              {number === current && <CheckRoundedIcon sx={{ color: 'primary.main' }} />}
            </ListItemButton>
          ))}
        </List>
      </ResponsiveDialog>
    </Stack>
  );
}
