import { Chip, Stack, Typography } from '@mui/material';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { EM_DASH } from '@duncit/table';
import { waGroupLabel } from '@duncit/utils';
import type { ContactRow } from '../browser.gql';

const CHIPS_SHOWN = 2;

/** The best name, with the WhatsApp and verified names under it when they add something. */
export function NameCell({ row }: Readonly<{ row: ContactRow }>) {
  const { t } = useTranslation();
  const extra = [
    row.push_name && row.push_name !== row.display_name ? t('crmWaGen.users.onWhatsapp', { vars: { name: row.push_name } }) : null,
    row.verified_name && row.verified_name !== row.display_name ? t('crmWaGen.users.verified', { vars: { name: row.verified_name } }) : null,
  ].filter(Boolean);
  return (
    <Stack component="span" sx={{ minWidth: 0 }}>
      {row.display_name ? (
        <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>
          {row.display_name}
        </Typography>
      ) : (
        <Typography component="span" variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
          {t('crmWaGen.users.noName')}
        </Typography>
      )}
      {extra.map((line) => (
        <Typography key={line} component="span" variant="caption" sx={{ color: 'text.secondary' }}>
          {line}
        </Typography>
      ))}
    </Stack>
  );
}

interface RefChip {
  jid: string;
  name: string;
  community_name?: string | null;
  is_admin?: boolean;
}

/** Groups or communities as chips, the first few and how many more; an admin's group is marked. */
export function RefChips({ refs }: Readonly<{ refs: readonly RefChip[] }>) {
  const { t } = useTranslation();
  if (refs.length === 0) return <span>{EM_DASH}</span>;
  const rest = refs.length - CHIPS_SHOWN;
  return (
    <Stack component="span" direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {refs.slice(0, CHIPS_SHOWN).map((ref) => (
        <Chip
          key={ref.jid}
          size="small"
          variant="outlined"
          color={ref.is_admin ? 'primary' : 'default'}
          icon={ref.is_admin ? <AdminPanelSettingsIcon titleAccess={t('crmWaGen.common.groupAdmin')} /> : undefined}
          label={waGroupLabel(ref, t)}
        />
      ))}
      {rest > 0 ? <Chip size="small" label={t('crmWaGen.common.more', { vars: { count: rest } })} /> : null}
    </Stack>
  );
}

/** The last message this person wrote in a group, and when. */
export function LastMessageCell({ row }: Readonly<{ row: ContactRow }>) {
  if (!row.last_message_at) return <span>{EM_DASH}</span>;
  return (
    <Stack component="span" sx={{ minWidth: 0 }}>
      <Typography component="span" variant="body2" noWrap title={row.last_message_text ?? undefined}>
        {row.last_message_text || EM_DASH}
      </Typography>
      <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
        {formatDateTime(row.last_message_at)}
      </Typography>
    </Stack>
  );
}

/** A yes shown as a chip, a no as plain text, so the eye finds the yeses. */
export function YesNoCell({ yes }: Readonly<{ yes: boolean }>) {
  const { t } = useTranslation();
  return yes ? <Chip size="small" color="info" variant="outlined" label={t('crmWa.common.yes')} /> : <span>{t('crmWa.common.no')}</span>;
}

/** Whether the person is already a lead. */
export function LeadCell({ row }: Readonly<{ row: ContactRow }>) {
  const { t } = useTranslation();
  return row.is_lead ? <Chip size="small" color="success" label={t('crmWaGen.users.isLead')} /> : <span>{t('crmWaGen.users.notLead')}</span>;
}

/** Whether the person already uses Duncit, and under which name. */
export function DuncitCell({ row }: Readonly<{ row: ContactRow }>) {
  const { t } = useTranslation();
  if (!row.is_duncit_user) return <span>{t('crmWaGen.users.notOnDuncit')}</span>;
  const name = row.duncit_user?.full_name;
  return (
    <Chip
      size="small"
      color="success"
      variant="outlined"
      icon={<VerifiedUserIcon />}
      label={name ? t('crmWaGen.users.onDuncitAs', { vars: { name } }) : t('crmWaGen.users.onDuncit')}
    />
  );
}
