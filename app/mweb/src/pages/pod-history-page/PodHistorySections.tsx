import { Box, Stack, Typography } from '@mui/material';
import { ambientDateFormatter } from '@duncit/app-settings';
import { spacing } from '@duncit/auth-tokens';
import { sectionPodHistory } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import PodHistoryNextCard from './PodHistoryNextCard';
import PodHistoryRow from './PodHistoryRow';
import type { PodHistoryItem } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

function Section({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <Box component="section">
      {title && (
        <Typography component="h2" sx={{ fontSize: 18, lineHeight: '26px', fontWeight: 700, mb: '14px' }}>
          {title}
        </Typography>
      )}
      {children}
    </Box>
  );
}

const rows = (items: PodHistoryItem[]) => items.map((item) => <PodHistoryRow key={item.id} item={item} />);

/** The next pod, the ones after it, then the past month by month. Native twin:
 * PodHistorySections. */
export default function PodHistorySections({ items }: Readonly<{ items: PodHistoryItem[] }>) {
  const { t } = useTranslation();
  const { next, upcoming, months } = sectionPodHistory(items);
  const formatter = ambientDateFormatter();

  return (
    <Stack data-testid="pod-history-list" sx={{ gap: `${spacing.sectionGap}px`, ...RISE_CHILDREN_SX }}>
      {next && (
        <Section title={t('mweb.podHistory.nextUp')}>
          <PodHistoryNextCard item={next} />
        </Section>
      )}
      {upcoming.length > 0 && <Section title={t('mweb.podHistory.upcomingHeading')}>{rows(upcoming)}</Section>}
      {months.map((month) => (
        <Section key={month.key} title={month.date ? formatter.formatPattern(month.date, 'MMMM yyyy') : ''}>
          {rows(month.items)}
        </Section>
      ))}
    </Stack>
  );
}
