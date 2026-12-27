import { Paper, Stack, Typography } from '@mui/material';
import type { PublishedDetail } from '@duncit/i18n';
import { SURFACE_SX } from '../../theme';

interface Props {
  testId: string;
  title: string;
  /** Said while Legal has published nothing, so the card never looks broken. */
  empty: string;
  details: PublishedDetail[];
}

/** One published record (the Grievance Officer, or the company), its blank fields left out. */
export default function PublishedDetailsCard({ testId, title, empty, details }: Readonly<Props>) {
  const filled = details.filter((detail) => detail.value);

  return (
    <Paper data-testid={testId} sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 600, mb: 1 }}>
        {title}
      </Typography>
      {filled.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {empty}
        </Typography>
      ) : (
        <Stack spacing={0.5}>
          {filled.map(({ field, label, value }) => (
            <Stack key={field} direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {label}
              </Typography>
              <Typography variant="body2" sx={{ textAlign: 'right', wordBreak: 'break-word' }}>
                {value}
              </Typography>
            </Stack>
          ))}
        </Stack>
      )}
    </Paper>
  );
}
