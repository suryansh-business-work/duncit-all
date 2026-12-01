import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Grid, Paper, Stack, Typography } from '@mui/material';
import { QueryGuard, StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { WaSelection } from '@duncit/utils';
import { reasonText } from '../../../components/wa-shared/reasonText';
import { WA_PREVIEW_BROADCAST, type BroadcastPreview } from '../waLeads.gql';

interface Props {
  selection: WaSelection;
  text: string;
  /** The account it goes out from; null for the first connected one. */
  accountId: string | null;
  /** Told how many people would get the message, once the server has counted them. */
  onEligible: (count: number) => void;
}

/** Codes for who is left out, with how many of them. */
const leftOut = (preview: BroadcastPreview) =>
  [
    { code: 'OPTED_OUT', count: preview.opted_out },
    { code: 'DO_NOT_CAMPAIGN', count: preview.do_not_campaign },
    { code: 'COOLDOWN', count: preview.cooldown },
    { code: 'NOT_ON_WHATSAPP', count: preview.not_on_whatsapp },
  ].filter((item) => item.count > 0);

function PreviewBody({ preview }: Readonly<{ preview: BroadcastPreview }>) {
  const { t } = useTranslation();
  const out = leftOut(preview);
  const tiles = [
    { key: 'eligible', label: t('crmWaLeads.send.willGet'), value: preview.eligible },
    { key: 'blocked', label: t('crmWaLeads.send.leftOut'), value: preview.blocked },
    { key: 'first', label: t('crmWaLeads.send.firstContacts'), value: preview.first_contacts },
    { key: 'days', label: t('crmWaLeads.send.days'), value: preview.days },
  ];
  return (
    <Stack spacing={2}>
      <Grid container spacing={1.5}>
        {tiles.map((tile) => (
          <Grid key={tile.key} size={{ xs: 6, md: 3 }}>
            <StatCard label={tile.label} value={tile.value} testId={`wa-preview-${tile.key}`} />
          </Grid>
        ))}
      </Grid>
      {preview.eligible > 0 && (
        <Typography variant="body2">{t('crmWaLeads.send.pace', { count: preview.days, vars: { perDay: preview.per_day } })}</Typography>
      )}
      {out.length > 0 && (
        <Stack spacing={0.5}>
          <Typography variant="subtitle2">{t('crmWaLeads.send.whyLeftOut')}</Typography>
          <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }} data-testid="wa-left-out">
            {out.map((item) => (
              <Typography key={item.code} component="li" variant="body2">
                {t('crmWaLeads.send.leftOutRow', { vars: { reason: reasonText(t, item.code), count: item.count } })}
              </Typography>
            ))}
          </Stack>
        </Stack>
      )}
      {preview.eligible === 0 && <Alert severity="error">{t('crmWaLeads.send.nobody')}</Alert>}
      {preview.warnings.length > 0 && (
        <Alert severity="warning" data-testid="wa-send-warnings">
          <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2 }}>
            {preview.warnings.map((code) => (
              <li key={code}>{reasonText(t, code)}</li>
            ))}
          </Stack>
        </Alert>
      )}
      {preview.sample.length > 0 && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">{t('crmWaLeads.send.samples')}</Typography>
          {preview.sample.map((item) => (
            <Paper key={item.phone} variant="outlined" sx={{ p: 1.5 }} data-testid="wa-send-sample">
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {[item.name, `+${item.phone}`].filter(Boolean).join(' · ')}
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {item.text}
              </Typography>
            </Paper>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

/** Step 2: who gets the message, who is left out and why, how long it takes, and how it reads. */
export default function CheckStep({ selection, text, accountId, onEligible }: Readonly<Props>) {
  const { data, loading, error } = useQuery<{ waPreviewBroadcast: BroadcastPreview }>(WA_PREVIEW_BROADCAST, {
    variables: { selection, text, account_id: accountId },
    fetchPolicy: 'network-only',
  });
  const preview = data?.waPreviewBroadcast;
  const eligible = preview?.eligible ?? 0;

  useEffect(() => {
    onEligible(eligible);
  }, [eligible, onEligible]);

  return (
    <QueryGuard loading={loading && !preview} error={error} notFound={!preview}>
      {() => preview && <PreviewBody preview={preview} />}
    </QueryGuard>
  );
}
