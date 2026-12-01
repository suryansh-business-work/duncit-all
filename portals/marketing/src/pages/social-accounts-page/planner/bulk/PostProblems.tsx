import { Alert, AlertTitle, Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { PostProblem } from './useBulkChanges';

interface Props {
  problems: readonly PostProblem[];
  onClose: () => void;
}

/** The posts a bulk change could not change, each with the reason it was given. Nothing when every post went through. */
export default function PostProblems({ problems, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  if (problems.length === 0) return null;
  return (
    <Alert severity="warning" onClose={onClose} closeText={t('shell.common.close')} data-testid="planner-problems">
      <AlertTitle>{t('marketing.planner.problems', { count: problems.length })}</AlertTitle>
      <Box component="ul" sx={{ m: 0, pl: 2 }}>
        {problems.map((problem) => (
          <li key={problem.key}>
            <Box component="span" sx={{ fontWeight: 600 }}>
              {problem.text.slice(0, 60)}
            </Box>
            {`: ${problem.message}`}
          </li>
        ))}
      </Box>
    </Alert>
  );
}
