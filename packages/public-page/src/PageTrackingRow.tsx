import { useId, useState } from 'react';
import { Dialog, DialogContent, IconButton, Stack, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import { useTranslation } from '@duncit/app-settings';
import { publicPageSummary, type PublicPageInsights } from '@duncit/utils';
import { ActionRow } from './ActionRow';
import { PublicPageStatsPanel } from './PublicPageStatsPanel';

interface Props {
  insights: PublicPageInsights;
  days: number;
  onDaysChange: (days: number) => void;
}

/** "Page tracking" as one row on a phone: the numbers open on their own full screen. */
export function PageTrackingRow({ insights, days, onDaysChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const summary = t('publicPage.stats.summary', { vars: publicPageSummary(insights) });

  return (
    <>
      <ActionRow
        icon={<InsightsRounded />}
        label={t('publicPage.stats.title')}
        detail={summary}
        onClick={() => setOpen(true)}
        testId="public-page-tracking"
      />
      <Dialog
        fullScreen
        open={open}
        onClose={() => setOpen(false)}
        aria-labelledby={titleId}
      >
        <DialogContent>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
            <IconButton
              aria-label={t('shell.common.close')}
              onClick={() => setOpen(false)}
              sx={{ border: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
              data-testid="public-page-tracking-close"
            >
              <ArrowBackRounded />
            </IconButton>
            <Typography id={titleId} variant="h6" component="h2" sx={{ fontWeight: 700 }}>
              {t('publicPage.stats.title')}
            </Typography>
          </Stack>
          <PublicPageStatsPanel insights={insights} days={days} onDaysChange={onDaysChange} />
        </DialogContent>
      </Dialog>
    </>
  );
}
