import { Chip, Link, Stack, Tooltip, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { EM_DASH } from '@duncit/table';
import { useTranslation, type Translate } from '@duncit/shell';
import { waGroupLabel } from '@duncit/utils';
import type { LeadRow, SourceRef } from '../waLeads.gql';

const waWebUrl = (phone: string) => `https://web.whatsapp.com/send?phone=${phone}`;

/** What a source is called: its name (its id when WhatsApp gives none), and a group's community with it. */
export const sourceName = (ref: SourceRef, t: Translate): string => waGroupLabel(ref, t);

const SHOWN_CHIPS = 2;

interface ChipItem {
  key: string;
  label: string;
  ai?: boolean;
}

/** The first few values as chips and how many more there are, all of them on hover. */
export function ShortChips({ items }: Readonly<{ items: readonly ChipItem[] }>) {
  const { t } = useTranslation();
  if (items.length === 0) return <span>{EM_DASH}</span>;
  const more = items.length - SHOWN_CHIPS;
  return (
    <Tooltip title={items.map((item) => item.label).join(', ')}>
      <Stack component="span" direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        {items.slice(0, SHOWN_CHIPS).map((item) => (
          <Chip
            key={item.key}
            size="small"
            variant="outlined"
            icon={item.ai ? <AutoAwesomeIcon titleAccess={t('crmWaLeads.table.byAi')} /> : undefined}
            label={item.label}
          />
        ))}
        {more > 0 && (
          <Typography component="span" variant="caption">
            {t('crmWaLeads.table.more', { vars: { count: more } })}
          </Typography>
        )}
      </Stack>
    </Tooltip>
  );
}

export function SourceChips({ refs }: Readonly<{ refs: readonly SourceRef[] | null | undefined }>) {
  const { t } = useTranslation();
  return <ShortChips items={(refs ?? []).map((ref) => ({ key: ref.jid, label: sourceName(ref, t) }))} />;
}

/** A person's tags first, then AI's that no one set by hand. */
export function leadTagItems(lead: Pick<LeadRow, 'tags' | 'ai_tags'>): ChipItem[] {
  const own = lead.tags ?? [];
  const seen = new Set(own.map((tag) => tag.toLowerCase()));
  const byAi = (lead.ai_tags ?? []).filter((tag) => !seen.has(tag.toLowerCase()));
  return [...own.map((tag) => ({ key: `own-${tag}`, label: tag })), ...byAi.map((tag) => ({ key: `ai-${tag}`, label: tag, ai: true }))];
}

/** The lead's name, with the name they use on WhatsApp beside it when it differs. */
export function NameCell({ lead }: Readonly<{ lead: LeadRow }>) {
  const { t } = useTranslation();
  const other = lead.push_name && lead.push_name !== lead.name ? lead.push_name : '';
  if (!lead.name && !other) return <Typography variant="body2" component="span" sx={{ color: 'text.secondary' }}>{t('crmWaLeads.table.noName')}</Typography>;
  return (
    <span title={[lead.name, other].filter(Boolean).join(' / ')}>
      {lead.name || other}
      {lead.name && other && (
        <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 0.75 }}>
          {t('crmWaLeads.table.waName', { vars: { name: other } })}
        </Typography>
      )}
    </span>
  );
}

export const renderName = (lead: LeadRow) => <NameCell lead={lead} />;

export const renderPhone = (lead: LeadRow) => (
  <Link
    href={waWebUrl(lead.phone)}
    target="_blank"
    rel="noopener"
    underline="hover"
    sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, color: 'success.dark', fontWeight: 600 }}
  >
    <WhatsAppIcon fontSize="small" color="success" />
    +{lead.phone}
  </Link>
);

export const renderTags = (lead: LeadRow) => <ShortChips items={leadTagItems(lead)} />;
export const renderGroups = (lead: LeadRow) => <SourceChips refs={lead.source_groups} />;
export const renderCommunities = (lead: LeadRow) => <SourceChips refs={lead.source_communities} />;

/** Why a lead is left out of bulk sends, as a chip, or a dash. */
export function campaignText(lead: Pick<LeadRow, 'opted_out_at' | 'do_not_campaign'>, t: Translate): string {
  if (lead.opted_out_at) return t('crmWaLeads.table.optedOut');
  return lead.do_not_campaign ? t('crmWa.common.yes') : t('crmWa.common.no');
}

export function CampaignCell({ lead }: Readonly<{ lead: LeadRow }>) {
  const { t } = useTranslation();
  const out = !!lead.opted_out_at || lead.do_not_campaign;
  return out ? <Chip size="small" color="warning" label={campaignText(lead, t)} /> : <span>{campaignText(lead, t)}</span>;
}

export const renderCampaign = (lead: LeadRow) => <CampaignCell lead={lead} />;

export function DuncitCell({ lead }: Readonly<{ lead: LeadRow }>) {
  const { t } = useTranslation();
  return lead.is_duncit_user ? <Chip size="small" color="success" label={t('crmWa.common.yes')} /> : <span>{t('crmWa.common.no')}</span>;
}

export const renderDuncit = (lead: LeadRow) => <DuncitCell lead={lead} />;
