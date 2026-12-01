import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { AI_REQUEST_STATUS_KEYS, aiRequestAmounts, type AiLimitsTranslate, type AiUsageRequest } from '@duncit/utils';

const TONE = { PENDING: 'info', APPROVED: 'success', REJECTED: 'error' } as const;

interface Props {
  t: AiLimitsTranslate;
  requests: readonly AiUsageRequest[];
  formatDateTime: (iso: string) => string;
}

/** The person's latest requests for more, with the admins' answer. */
export default function AiUsageRequests({ t, requests, formatDateTime }: Readonly<Props>) {
  if (requests.length === 0) return null;
  return (
    <Card variant="outlined" data-testid="ai-usage-requests">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ pb: 1 }}>
          {t('aiLimits.page.requests')}
        </Typography>
        <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {requests.map((request) => (
            <Stack component="li" key={request.id} spacing={0.25}>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="body2">{aiRequestAmounts(request, t)}</Typography>
                <Chip size="small" color={TONE[request.status]} label={t(AI_REQUEST_STATUS_KEYS[request.status])} />
              </Stack>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {`${formatDateTime(request.created_at)} · ${request.reason}`}
              </Typography>
              {request.decision_note !== '' && <Typography variant="caption">{request.decision_note}</Typography>}
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
