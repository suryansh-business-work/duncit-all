import { useId, useState } from 'react';
import { Box, Dialog, DialogContent, IconButton } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import { useTranslation } from '@duncit/app-settings';
import { publicPageTiles, type PublicPageInsights } from '@duncit/utils';
import { ActionRow } from './ActionRow';
import { PublicPageStatsPanel } from './PublicPageStatsPanel';

interface Props {
  insights: PublicPageInsights;
  days: number;
  onDaysChange: (days: number) => void;
}

/** The two numbers the row shows before it is opened. */
const SUMMARY_KEYS = ['clicks', 'paid'];

/** "Page tracking" as one row on a phone: the numbers open on their own full screen. */
export function PageTrackingRow({ insights, days, onDaysChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const summary = publicPageTiles(insights)
    .filter((tile) => SUMMARY_KEYS.includes(tile.key))
    .map((tile) => `${t(tile.labelKey)} ${tile.value}`)
    .join(' · ');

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
          <span id={titleId} hidden>
            {t('publicPage.stats.title')}
          </span>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <IconButton
              aria-label={t('shell.common.close')}
              onClick={() => setOpen(false)}
              data-testid="public-page-tracking-close"
            >
              <CloseRounded />
            </IconButton>
          </Box>
          <PublicPageStatsPanel insights={insights} days={days} onDaysChange={onDaysChange} />
        </DialogContent>
      </Dialog>
    </>
  );
}
