import type { ReactNode } from 'react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../i18n';

interface Props {
  testId: string;
  onClear: () => void;
  children: ReactNode;
}

/** The card of the record picked on a map or in its table, with the button that lets go of it. */
export default function SelectedFrame({ testId, onClear, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" component="section" aria-label={t('strategic.selected.heading')} data-testid={testId}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Typography variant="overline" component="p">
            {t('strategic.selected.heading')}
          </Typography>
          <DuncitIconButton size="small" aria-label={t('strategic.selected.clear')} onClick={onClear}>
            <CloseIcon fontSize="small" />
          </DuncitIconButton>
        </Stack>
        {children}
      </CardContent>
    </Card>
  );
}
