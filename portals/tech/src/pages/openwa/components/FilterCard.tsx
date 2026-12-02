import type { FormEventHandler, ReactNode } from 'react';
import { Card, CardContent, Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  label: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClear: () => void;
  children: ReactNode;
}

/** The filter boxes above a table, with Apply and Clear. */
export default function FilterCard({ label, onSubmit, onClear, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined">
      <CardContent>
        <form noValidate onSubmit={onSubmit} aria-label={label}>
          <Stack spacing={1}>
            <Grid container spacing={2}>
              {children}
            </Grid>
            <Stack direction="row" spacing={1}>
              <DuncitButton type="submit">{t('openwa.filters.apply')}</DuncitButton>
              <DuncitButton variant="text" onClick={onClear}>
                {t('openwa.filters.clear')}
              </DuncitButton>
            </Stack>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}

/** The width of one filter box in the grid. */
export const FILTER_CELL = { xs: 12, sm: 6, lg: 4 } as const;
