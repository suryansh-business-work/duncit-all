import { Card, CardActions, CardContent, Chip, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { fromWaFilter } from '@duncit/utils';
import type { WaLeadListRow } from '../../../components/wa-shared/waOps.gql';
import { groupText, ruleText } from '../filter/ruleText';
import type { LeadFacets } from '../waLeads.gql';

interface Props {
  list: WaLeadListRow;
  facets: LeadFacets | null;
  onOpen: () => void;
  onSend: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const KIND_KEYS: Readonly<Record<string, string>> = {
  MANUAL: 'crmWaLeads.lists.kindManual',
  SMART: 'crmWaLeads.lists.kindSmart',
  AI: 'crmWaLeads.lists.kindAi',
};

/** One lead list: how its leads are chosen, how many there are, and how many may be written to. */
export default function ListCard({ list, facets, onOpen, onSend, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const filter = list.filter ? fromWaFilter(list.filter) : null;
  const lines = filter
    ? [...filter.rules.map((rule) => ruleText(rule, t, facets)), ...filter.groups.map((group) => groupText(group, t, facets))]
    : [];
  const joiner = filter?.match === 'ANY' ? t('crmWaLeads.filter.any') : t('crmWaLeads.filter.all');

  return (
    <Card variant="outlined" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }} data-testid={`wa-list-${list.id}`}>
      <CardContent sx={{ flex: 1 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700, flex: 1, wordBreak: 'break-word' }}>
              {list.name}
            </Typography>
            <Chip size="small" variant="outlined" label={t(KIND_KEYS[list.kind] ?? 'crmWa.common.unknown')} />
          </Stack>
          {list.description && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {list.description}
            </Typography>
          )}
          {lines.length > 0 && (
            <Typography variant="body2">{lines.length > 1 ? `${joiner}: ${lines.join(' / ')}` : lines[0]}</Typography>
          )}
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {t('crmWaLeads.lists.leads', { count: list.leads_count })}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('crmWaLeads.lists.sendable', { count: list.sendable_count })}
          </Typography>
          {list.updated_at && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('crmWaLeads.lists.updated', { vars: { date: formatDateTime(list.updated_at) } })}
            </Typography>
          )}
        </Stack>
      </CardContent>
      <CardActions sx={{ flexWrap: 'wrap' }}>
        <DuncitButton size="small" onClick={onOpen} aria-label={t('crmWaLeads.lists.openNamed', { vars: { name: list.name } })}>
          {t('crmWaLeads.lists.open')}
        </DuncitButton>
        <DuncitButton
          size="small"
          startIcon={<SendIcon />}
          disabled={list.sendable_count === 0}
          onClick={onSend}
          aria-label={t('crmWaLeads.lists.sendNamed', { vars: { name: list.name } })}
        >
          {t('crmWaLeads.bulk.send')}
        </DuncitButton>
        <DuncitIconButton size="small" sx={{ ml: 'auto' }} aria-label={t('crmWaLeads.lists.editNamed', { vars: { name: list.name } })} onClick={onEdit}>
          <EditIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton size="small" color="error" aria-label={t('crmWaLeads.lists.deleteNamed', { vars: { name: list.name } })} onClick={onDelete}>
          <DeleteIcon fontSize="small" />
        </DuncitIconButton>
      </CardActions>
    </Card>
  );
}
