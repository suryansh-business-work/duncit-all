import { Pagination, Stack } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  testId: string;
}

/** Page through a desk; nothing to show for a single page. Native twin: brand-studio/DeskPager. */
export default function DeskPager({ page, pages, onPage, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  return (
    <Stack sx={{ alignItems: 'center' }}>
      <Pagination
        data-testid={testId}
        count={pages}
        page={Math.min(page, pages)}
        onChange={(_, next) => onPage(next)}
        getItemAriaLabel={(type, item) => {
          if (type === 'previous') return t('mweb.brandOrders.previousPage');
          if (type === 'next') return t('mweb.brandOrders.nextPage');
          return t('mweb.brandOrders.pageOf', { vars: { page: item ?? 1, pages } });
        }}
      />
    </Stack>
  );
}
