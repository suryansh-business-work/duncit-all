import { Box, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialBoost, SocialBoostNote, SocialBoostSegmentKind } from '@duncit/gql-types';
import { formatCount, formatCurrency } from '@duncit/utils';
import { VERDICT_COLOR, VERDICT_KEY, noteText } from './labels';

const SEGMENT_TITLE: Record<SocialBoostSegmentKind, string> = {
  AUDIENCE: 'marketing.boosts.audience',
  PLACEMENT: 'marketing.boosts.placement',
};

function Notes({ title, group, notes }: Readonly<{ title: string; group: 'reason' | 'next'; notes: SocialBoostNote[] }>) {
  const { t } = useTranslation();
  if (notes.length === 0) return null;
  return (
    <Box>
      <Typography component="h3" variant="subtitle2">
        {title}
      </Typography>
      <List dense disablePadding>
        {notes.map((note) => (
          <ListItem key={note.code} disableGutters>
            <ListItemText primary={noteText(t, group, note)} />
          </ListItem>
        ))}
      </List>
    </Box>
  );
}

/** How the ad is doing: its figures, the verdict, why, what next, and who answered. */
export default function BoostResult({ boost }: Readonly<{ boost: SocialBoost }>) {
  const { t } = useTranslation();
  const money = (value: number) => formatCurrency(value, boost.currency, 2);
  const figures = [
    ['marketing.boosts.spend', money(boost.spend)],
    ['marketing.boosts.reach', formatCount(boost.reach)],
    ['marketing.boosts.impressions', formatCount(boost.impressions)],
    ['marketing.boosts.clicks', formatCount(boost.link_clicks)],
    ['marketing.boosts.frequency', boost.frequency.toFixed(1)],
  ];
  return (
    <Stack spacing={2}>
      <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(5, 1fr)' }, gap: 1, m: 0 }}>
        {figures.map(([key, value]) => (
          <Box key={key}>
            <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
              {t(key)}
            </Typography>
            <Typography component="dd" variant="h6" sx={{ m: 0 }}>
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
      <Chip color={VERDICT_COLOR[boost.verdict]} label={t(VERDICT_KEY[boost.verdict])} sx={{ alignSelf: 'flex-start' }} />
      <Notes title={t('marketing.boosts.why')} group="reason" notes={boost.reasons} />
      <Notes title={t('marketing.boosts.nextStep')} group="next" notes={boost.suggestions} />
      {(['AUDIENCE', 'PLACEMENT'] as const).map((kind) => {
        const rows = boost.segments.filter((segment) => segment.kind === kind);
        if (rows.length === 0) return null;
        return (
          <Box key={kind}>
            <Typography component="h3" variant="subtitle2">
              {t(SEGMENT_TITLE[kind])}
            </Typography>
            <List dense disablePadding>
              {rows.map((segment) => (
                <ListItem key={segment.label} disableGutters>
                  <ListItemText
                    primary={segment.label}
                    secondary={t('marketing.boosts.segment', {
                      vars: { reach: formatCount(segment.reach), clicks: formatCount(segment.link_clicks), spend: money(segment.spend) },
                    })}
                  />
                </ListItem>
              ))}
            </List>
          </Box>
        );
      })}
    </Stack>
  );
}
