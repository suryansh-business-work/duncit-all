import { Chip, Stack, Typography } from '@mui/material';
import { useReputationCopy } from '../copy';
import type { Dashboard } from '../reputation.documents';
import { themeLabel } from '../reputation.rules';
import Panel from '../Panel';

type Theme = Dashboard['feedback']['issues'][number];

function ThemeChips({ themes, color, testId }: Readonly<{ themes: readonly Theme[]; color: 'success' | 'warning'; testId: string }>) {
  const { t, has } = useReputationCopy();
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }} data-testid={testId}>
      {themes.map((theme) => (
        <Chip key={theme.tag} color={color} variant="outlined" label={`${themeLabel(t, has, theme.tag)} · ${theme.count}`} />
      ))}
    </Stack>
  );
}

/** What guests liked and raised (their quick notes), and the categories averaging under 3.5 — worked out without AI. */
export default function Themes({ feedback }: Readonly<{ feedback: Dashboard['feedback'] }>) {
  const { t } = useReputationCopy();
  const improve = feedback.improve_categories;
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
      <Panel title={t('venueReputation.overview.praised')} testId="reputation-praised">
        <ThemeChips themes={feedback.positive_themes} color="success" testId="reputation-praised-tags" />
      </Panel>
      <Panel title={t('venueReputation.overview.issues')} testId="reputation-issues">
        <ThemeChips themes={feedback.issues} color="warning" testId="reputation-issue-tags" />
      </Panel>
      <Panel title={t('venueReputation.overview.improve')} testId="reputation-improve">
        {improve.length > 0 ? (
          <Stack component="ul" sx={{ m: 0, pl: 2.5 }}>
            {improve.map((category) => (
              <Typography key={category} component="li" variant="body2">
                {t(`venueReputation.categories.${category}`)}
              </Typography>
            ))}
          </Stack>
        ) : (
          <Typography variant="body2">{t('venueReputation.overview.improveNone')}</Typography>
        )}
      </Panel>
    </Stack>
  );
}
