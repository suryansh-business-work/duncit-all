import { Box, Link, Stack, Typography } from '@mui/material';
import type { WebsiteExperienceIssue } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { STEP_LABEL } from '../copy/steps';
import { stepOf, type StepKey } from '../errors';

interface Props {
  issues: readonly WebsiteExperienceIssue[];
  /** Opens the step a mistake stands on; without it the step is only named. */
  onFix?: (step: StepKey) => void;
}

/** What has to be fixed, each under the step of the editor it stands on. */
export default function IssueList({ issues, onFix }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack component="ul" spacing={0.75} aria-label={t('marketing.websiteExperience.issue.list')} sx={{ m: 0, pl: 2.5 }}>
      {issues.map(({ path, message }) => {
        const step = stepOf(path);
        return (
          <Box component="li" key={`${path}:${message}`}>
            {onFix ? (
              <Link component="button" type="button" onClick={() => onFix(step)} sx={{ verticalAlign: 'baseline', fontWeight: 600 }}>
                {t(STEP_LABEL[step])}
              </Link>
            ) : (
              <Typography component="span" variant="body2" sx={{ fontWeight: 600 }}>
                {t(STEP_LABEL[step])}
              </Typography>
            )}
            <Typography component="span" variant="body2" sx={{ ml: 1 }}>
              {message}
            </Typography>
          </Box>
        );
      })}
    </Stack>
  );
}
