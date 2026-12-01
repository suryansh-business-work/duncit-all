import type { ReactNode } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Chip, Grid, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { formatDateTime } from '@duncit/app-settings';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { InfoRow, SectionCard } from '@duncit/ui';
import { waNumberStatusView } from '@duncit/utils';
import DuncitUserBox from '../../../components/wa-shared/DuncitUserBox';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { leadTagItems, sourceName } from '../leads/leadCells';
import { WA_CHECK_NUMBER, type LeadDetail, type SourceRef } from '../waLeads.gql';

type Row = { key: string; label: string; value: ReactNode };

function Rows({ rows }: Readonly<{ rows: Row[] }>) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
      {rows.map((row) => (
        <InfoRow key={row.key} label={row.label} value={row.value} testId={`wa-fact-${row.key}`} />
      ))}
    </Box>
  );
}

const when = (iso: string | null | undefined): string => (iso ? formatDateTime(iso) : EM_DASH);

function SourceList({ title, refs }: Readonly<{ title: string; refs: readonly SourceRef[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={title}>
      {refs.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crmWaLeads.detail.none')}
        </Typography>
      ) : (
        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {refs.map((ref) => (
            <Chip key={ref.jid} size="small" variant="outlined" label={sourceName(ref, t)} />
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}

function NumberCheck({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  const { run, saving, error } = useWaAction('WaLeadNumber');
  const [check] = useMutation(WA_CHECK_NUMBER, { variables: { id: lead.id } });
  return (
    <Stack spacing={1} sx={{ mt: 2 }}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <DuncitButton
          size="small"
          variant="outlined"
          loading={saving}
          onClick={() => fireAndForget(run('check', () => check()), logs.portal.crm, 'WaLeadNumber', 'check')}
        >
          {t('crmWaLeads.detail.checkNumber')}
        </DuncitButton>
        <Typography variant="body2" role="status">
          {t(waNumberStatusView(lead.number_status).labelKey)}
        </Typography>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}

function AiCard({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  const text = lead.ai_summary || t('crmWaLeads.detail.notTagged');
  return (
    <SectionCard title={t('crmWa.field.aiSummary')} icon={<AutoAwesomeIcon color="primary" />}>
      <Typography variant="body2">{text}</Typography>
      {lead.ai_tagged_at && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crmWaLeads.detail.aiMeta', { vars: { percent: Math.round(lead.ai_confidence * 100), date: formatDateTime(lead.ai_tagged_at) } })}
        </Typography>
      )}
    </SectionCard>
  );
}

/** Everything known about a lead: who and where, tags, sources, messages, and their Duncit account. */
export default function OverviewTab({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  const text = (key: string, label: string, value: string | null | undefined): Row => ({ key, label, value: value || EM_DASH });
  const tags = leadTagItems(lead);

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Stack spacing={2}>
          <SectionCard title={t('crmWaLeads.detail.person')}>
            <Rows
              rows={[
                text('push', t('crmWa.field.pushName'), lead.push_name),
                text('type', t('crmWa.field.userType'), lead.user_type),
                text('language', t('crmWa.field.language'), lead.language),
                text('city', t('crmWa.field.city'), lead.city),
                text('area', t('crmWa.field.area'), lead.area),
                text('state', t('crmWa.field.state'), lead.state),
                text('country', t('crmWa.field.country'), lead.country),
                text('account', t('crmWa.field.account'), lead.source_account ? `+${lead.source_account}` : null),
                { key: 'added', label: t('crmWa.field.importedAt'), value: when(lead.imported_at) },
                { key: 'checked', label: t('crmWaLeads.detail.checkedAt'), value: when(lead.number_checked_at) },
              ]}
            />
            <NumberCheck lead={lead} />
          </SectionCard>
          <SectionCard title={t('crmWa.field.tags')}>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }} data-testid="wa-lead-tags">
              {tags.length === 0 && <Typography variant="body2">{t('crmWaLeads.detail.none')}</Typography>}
              {tags.map((tag) => (
                <Chip
                  key={tag.key}
                  size="small"
                  variant="outlined"
                  icon={tag.ai ? <AutoAwesomeIcon titleAccess={t('crmWaLeads.table.byAi')} /> : undefined}
                  label={tag.label}
                />
              ))}
            </Stack>
          </SectionCard>
          <AiCard lead={lead} />
          {lead.notes && (
            <SectionCard title={t('crmWa.field.notes')}>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {lead.notes}
              </Typography>
            </SectionCard>
          )}
        </Stack>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Stack spacing={2}>
          <DuncitUserBox user={lead.duncit_user} />
          <SectionCard title={t('crmWaLeads.detail.messages')}>
            <Rows
              rows={[
                { key: 'sent', label: t('crmWa.field.messagesSent'), value: lead.messages_sent },
                { key: 'received', label: t('crmWa.field.messagesReceived'), value: lead.messages_received },
                { key: 'groupMessages', label: t('crmWa.field.groupMessages'), value: lead.group_messages },
                { key: 'replied', label: t('crmWa.field.hasReplied'), value: lead.has_replied ? t('crmWa.common.yes') : t('crmWa.common.no') },
                { key: 'lastSent', label: t('crmWa.field.lastSentAt'), value: when(lead.last_sent_at) },
                { key: 'lastReceived', label: t('crmWa.field.lastReceivedAt'), value: when(lead.last_received_at) },
                { key: 'lastMessage', label: t('crmWa.field.lastMessageAt'), value: when(lead.last_message_at) },
                text('lastText', t('crmWa.field.lastMessage'), lead.last_message_text),
              ]}
            />
          </SectionCard>
          <SourceList title={t('crmWaLeads.detail.groups', { vars: { total: lead.source_groups.length } })} refs={lead.source_groups} />
          <SourceList title={t('crmWaLeads.detail.communities', { vars: { total: lead.source_communities.length } })} refs={lead.source_communities} />
        </Stack>
      </Grid>
    </Grid>
  );
}
