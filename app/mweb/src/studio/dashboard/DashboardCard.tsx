import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { SURFACE_SX } from '../../theme';
import { HelpTip } from '@duncit/ui';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  title: string;
  /** What the figure counts, behind the info button. */
  info: string;
  testId: string;
  children: ReactNode;
}

/** A dashboard card: its title with an info button, then its figure and chart. */
export default function DashboardCard({ title, info, testId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack component="section" data-testid={testId} spacing={2} sx={{ ...SURFACE_SX, p: 2, borderRadius: AIRY.radius }}>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <Typography component="h2" sx={{ fontSize: 19, fontWeight: 700, lineHeight: '24px' }}>
          {title}
        </Typography>
        <HelpTip title={info} label={t('studioMenu.infoButton', { vars: { label: title } })} />
      </Stack>
      {children}
    </Stack>
  );
}
