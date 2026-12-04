import { Alert, AlertTitle, Box, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { EvidenceView } from '../queries';
import { verificationLabel, type Translate } from '../shared';

const SEVERITY = { VERIFIED: 'success', PARTIALLY_VERIFIED: 'warning', UNVERIFIED: 'error', UNSUPPORTED: 'info', NO_DATA: 'info' } as const;

/** What each verdict means for the person reading it. UNVERIFIED is "could not be read", never "empty". */
function explain(verification: string, t: Translate): string {
  const lines: Record<string, string> = {
    VERIFIED: t('openwa.evidence.verified'),
    PARTIALLY_VERIFIED: t('openwa.evidence.partial'),
    UNVERIFIED: t('openwa.evidence.unverified'),
    UNSUPPORTED: t('openwa.evidence.unsupported'),
    NO_DATA: t('openwa.evidence.noData'),
  };
  return lines[verification];
}

function sourceLabel(source: string, t: Translate): string {
  const labels: Record<string, string> = {
    OPENWA_LIVE: t('openwa.source.live'),
    OPENWA_STORE: t('openwa.source.store'),
    DUNCIT_CACHE: t('openwa.source.cache'),
    DUNCIT_REGISTRY: t('openwa.source.registry'),
    DUNCIT_EVENTS: t('openwa.source.events'),
  };
  return labels[source] ?? source;
}

function Fact({ name, value }: Readonly<{ name: string; value: string }>) {
  return (
    <Box component="div">
      <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
        {name}
      </Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, wordBreak: 'break-word' }}>
        {value}
      </Typography>
    </Box>
  );
}

/** How far an answer from the gateway can be trusted: its verdict, where it came from, when, and why. */
export default function EvidenceBanner({ evidence }: Readonly<{ evidence: EvidenceView }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const when = formatDateTime(evidence.synced_at);
  const page = evidence.page;
  const facts = [
    { name: t('openwa.evidence.source'), value: sourceLabel(evidence.source, t) },
    { name: t('openwa.evidence.when'), value: evidence.live ? t('openwa.evidence.liveAt', { vars: { time: when } }) : t('openwa.evidence.cachedAt', { vars: { time: when } }) },
    { name: t('openwa.evidence.account'), value: evidence.scope.account_phone ?? evidence.scope.account_id ?? t('openwa.none') },
    { name: t('openwa.evidence.chat'), value: [evidence.scope.chat_id, evidence.scope.chat_kind].filter(Boolean).join(' · ') || t('openwa.none') },
    { name: t('openwa.evidence.capability'), value: evidence.capability?.op ?? t('openwa.none') },
  ];
  if (page) {
    const more = page.complete ? t('openwa.evidence.complete') : t('openwa.evidence.incomplete');
    facts.push({ name: t('openwa.evidence.returned'), value: `${page.returned} · ${more}` });
  }
  return (
    <Alert severity={SEVERITY[evidence.verification]} data-testid="openwa-evidence">
      <AlertTitle>{verificationLabel(evidence.verification, t)}</AlertTitle>
      <Stack spacing={1.5}>
        <Typography variant="body2">{explain(evidence.verification, t)}</Typography>
        <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
          {facts.map((fact) => (
            <Fact key={fact.name} name={fact.name} value={fact.value} />
          ))}
        </Box>
        {evidence.error ? (
          <Typography variant="body2" role="alert">
            {t('openwa.evidence.error', { vars: { code: evidence.error.code, message: evidence.error.message } })}
          </Typography>
        ) : null}
        {evidence.reasons.length > 0 ? (
          <Box>
            <Typography variant="caption" component="h3" sx={{ color: 'text.secondary' }}>
              {t('openwa.evidence.reasons')}
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
              {evidence.reasons.map((reason) => (
                <Typography key={reason} component="li" variant="body2">
                  {reason}
                </Typography>
              ))}
            </Box>
          </Box>
        ) : null}
      </Stack>
    </Alert>
  );
}
