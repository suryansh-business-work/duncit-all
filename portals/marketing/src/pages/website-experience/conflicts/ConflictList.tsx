import { Link as RouterLink } from 'react-router';
import { Alert, AlertTitle, Box, Link, Stack } from '@mui/material';
import type { WebsiteExperienceConflict } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { COMPONENT_LABEL } from '../copy/component-copy';
import { KIND_LABEL, PLACEMENT_LABEL, SEVERITY_LABEL, SITE_LABEL, wordOf } from '../copy/words';
import { recordPath, WEBSITE_CAMPAIGNS_PATH, WEBSITE_OCCASIONS_PATH } from '../paths';

type Conflict = WebsiteExperienceConflict;

/** One for each pair and place: the same two meet on several websites, and that is one thing to fix on each. */
const keyOf = (conflict: Conflict): string => [conflict.site, conflict.component_id, conflict.other_id, conflict.other_component_id].join(':');

const otherPath = ({ other_kind, other_id }: Conflict): string => recordPath(other_kind === 'CAMPAIGN' ? WEBSITE_CAMPAIGNS_PATH : WEBSITE_OCCASIONS_PATH, other_id);

function ConflictAlert({ conflict }: Readonly<{ conflict: Conflict }>) {
  const { t } = useTranslation();
  const { severity, site, placement, other_component_type, winner, reason, suggestion } = conflict;
  const where = t('marketing.websiteExperience.conflict.where', { vars: { severity: t(SEVERITY_LABEL[severity]), site: t(SITE_LABEL[site]), place: t(PLACEMENT_LABEL[placement]) } });
  return (
    <Alert severity={severity === 'BLOCKING' ? 'error' : 'warning'} component="li" data-testid="conflict">
      <AlertTitle>{where}</AlertTitle>
      <Stack spacing={0.5}>
        <Box>
          {t('marketing.websiteExperience.conflict.with', { vars: { kind: t(KIND_LABEL[conflict.other_kind]), component: wordOf(t, COMPONENT_LABEL, other_component_type) } })}{' '}
          <Link component={RouterLink} to={otherPath(conflict)} target="_blank" rel="noopener">
            {conflict.other_name}
          </Link>
        </Box>
        <Box>{reason}</Box>
        <Box>{t(winner === 'THIS' ? 'marketing.websiteExperience.conflict.thisShows' : 'marketing.websiteExperience.conflict.otherShows')}</Box>
        <Box sx={{ fontWeight: 600 }}>{suggestion}</Box>
      </Stack>
    </Alert>
  );
}

/** What would meet on the websites: where, with what, which of the two visitors see, and what would resolve it. */
export default function ConflictList({ conflicts }: Readonly<{ conflicts: readonly Conflict[] }>) {
  const { t } = useTranslation();
  return (
    <Stack component="ul" spacing={1} aria-label={t('marketing.websiteExperience.conflict.list')} sx={{ m: 0, p: 0, listStyle: 'none' }}>
      {conflicts.map((conflict) => (
        <ConflictAlert key={keyOf(conflict)} conflict={conflict} />
      ))}
    </Stack>
  );
}
