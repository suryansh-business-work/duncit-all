import { useQuery } from '@apollo/client/react';
import { Alert, Avatar, Box, Card, CardContent, Chip, Link, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { waInitials, waNumberStatusView, waPersonName, waStageView } from '@duncit/utils';
import CodeChip from '../../../components/wa-shared/CodeChip';
import { WA_PROFILE_PICTURE } from '../../../components/wa-shared/waOps.gql';
import type { LeadDetail } from '../waLeads.gql';
import { isOptedOut } from './leadRules';

/** Short facts about a lead that are true, each as a chip. */
function useFacts(lead: LeadDetail) {
  const { t } = useTranslation();
  return [
    { key: 'business', on: lead.is_business, label: t('crmWa.field.business') },
    { key: 'admin', on: lead.is_group_admin, label: t('crmWa.field.groupAdmin') },
    { key: 'contact', on: lead.is_my_contact, label: t('crmWa.field.myContact') },
  ].filter((fact) => fact.on);
}

/** Who the lead is at a glance, and anything that changes how to treat them. */
export default function LeadHeader({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  const facts = useFacts(lead);
  // Read live from WhatsApp; without it the initials stand in.
  const { data } = useQuery<{ waProfilePicture: string | null }>(WA_PROFILE_PICTURE, { variables: { phone: lead.phone } });
  const name = waPersonName(lead, t('crmWa.common.hiddenNumber'));
  const optedOut = isOptedOut(lead);
  // The account is looked up as the page opens; the saved flag may be older than it.
  const onDuncit = lead.duncit_user !== null || lead.is_duncit_user;

  return (
    <Stack spacing={1.5}>
      <Card variant="outlined">
        <CardContent>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Avatar alt="" src={data?.waProfilePicture ?? undefined} sx={{ width: 64, height: 64, bgcolor: 'primary.main' }}>
              {waInitials(name)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h2" variant="h6" sx={{ fontWeight: 800, wordBreak: 'break-word' }}>
                {name}
              </Typography>
              <Link href={`https://web.whatsapp.com/send?phone=${lead.phone}`} target="_blank" rel="noopener" underline="hover">
                +{lead.phone}
              </Link>
              <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 1 }} data-testid="wa-lead-chips">
                <CodeChip view={waStageView(lead.stage)} />
                <CodeChip view={waNumberStatusView(lead.number_status)} variant="outlined" />
                {onDuncit && <Chip size="small" color="success" label={t('crmWa.field.duncitUser')} />}
                {facts.map((fact) => (
                  <Chip key={fact.key} size="small" variant="outlined" label={fact.label} />
                ))}
                {lead.do_not_campaign && <Chip size="small" color="warning" label={t('crmWa.field.doNotCampaign')} />}
                {optedOut && <Chip size="small" color="error" label={t('crmWaLeads.table.optedOut')} />}
              </Stack>
            </Box>
          </Stack>
        </CardContent>
      </Card>
      {optedOut && lead.opted_out_at && (
        <Alert severity="error" data-testid="wa-opted-out">
          {t('crmWaLeads.detail.optedOut', { vars: { date: formatDateTime(lead.opted_out_at) } })}
        </Alert>
      )}
      {onDuncit && (
        <Alert severity="info" data-testid="wa-already-duncit">
          {t('crmWaLeads.detail.alreadyDuncit', { vars: { name: lead.duncit_user?.full_name || name } })}
        </Alert>
      )}
      {lead.do_not_campaign && (
        <Alert severity="warning" data-testid="wa-no-campaign">
          {t('crmWaLeads.detail.noCampaign', {
            vars: {
              by: lead.do_not_campaign_by || t('crmWa.common.unknown'),
              date: lead.do_not_campaign_at ? formatDateTime(lead.do_not_campaign_at) : t('crmWa.common.unknown'),
            },
          })}{' '}
          {lead.do_not_campaign_reason}
        </Alert>
      )}
    </Stack>
  );
}
