import { Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { SUGGESTION_LABEL } from '../copy';
import { SUGGESTION_STATUSES, type SuggestionStatus } from '../types';

interface Props {
  count: number;
  busy: boolean;
  onStatus: (status: SuggestionStatus) => void;
}

/** What the ticked suggestions are moved to, all together. */
export default function BulkBar({ count, busy, onStatus }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1 }} data-testid="suggestion-bulk">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" role="status">
          {t('marketing.competitors.suggestions.ticked', { vars: { count: String(count) } })}
        </Typography>
        {SUGGESTION_STATUSES.map((status) => (
          <DuncitButton key={status} size="small" variant="outlined" disabled={busy} onClick={() => onStatus(status)}>
            {t(SUGGESTION_LABEL[status])}
          </DuncitButton>
        ))}
      </Stack>
    </Paper>
  );
}
