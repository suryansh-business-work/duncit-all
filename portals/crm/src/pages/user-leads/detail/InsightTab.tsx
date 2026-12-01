import { Alert, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { CopyButton, EmptyState, SectionCard } from '@duncit/ui';
import type { LeadInsight } from '../waLeads.gql';

interface Props {
  insight: LeadInsight | null;
  busy: boolean;
  error: string | null;
  onAsk: () => Promise<unknown>;
  /** Takes the suggested reply into the composer. */
  onUse: (text: string) => void;
}

/** What AI reads out of the messages: what they want, what to do next, and a reply to start from. */
export default function InsightTab({ insight, busy, error, onAsk, onUse }: Readonly<Props>) {
  const { t } = useTranslation();
  const ask = (
    <DuncitButton
      variant={insight ? 'outlined' : 'contained'}
      startIcon={<AutoAwesomeIcon />}
      loading={busy}
      onClick={() => fireAndForget(onAsk(), logs.portal.crm, 'WaLeadInsight', 'ask')}
    >
      {insight ? t('crmWaLeads.insight.again') : t('crmWaLeads.insight.ask')}
    </DuncitButton>
  );
  const parts = insight
    ? [
        { key: 'summary', title: t('crmWaLeads.insight.summary'), text: insight.summary },
        { key: 'intent', title: t('crmWaLeads.insight.intent'), text: insight.intent },
        { key: 'next', title: t('crmWaLeads.insight.nextStep'), text: insight.next_step },
      ]
    : [];

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {insight ? (
        <>
          {parts.map((part) => (
            <SectionCard key={part.key} title={part.title}>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {part.text || t('crmWaLeads.detail.none')}
              </Typography>
            </SectionCard>
          ))}
          {insight.suggested_reply && (
            <SectionCard
              title={t('crmWaLeads.insight.reply')}
              action={
                <CopyButton
                  text={insight.suggested_reply}
                  label={t('crmWaLeads.insight.copy')}
                  doneMessage={t('crmWaLeads.insight.copied')}
                  failedMessage={t('crmWaLeads.insight.copyFailed')}
                />
              }
            >
              <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                  {insight.suggested_reply}
                </Typography>
                <DuncitButton size="small" variant="contained" onClick={() => onUse(insight.suggested_reply)}>
                  {t('crmWaLeads.insight.use')}
                </DuncitButton>
              </Stack>
            </SectionCard>
          )}
          <Stack direction="row">{ask}</Stack>
        </>
      ) : (
        <EmptyState icon={<AutoAwesomeIcon />} title={t('crmWaLeads.insight.emptyTitle')} body={t('crmWaLeads.insight.emptyBody')} action={ask} />
      )}
    </Stack>
  );
}
