import { useState, type ReactNode } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation, type Translate } from '@duncit/shell';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { waGroupLabel, waPhoneLabel } from '@duncit/utils';
import type { ContactDetail } from '../browser.gql';

/** Chips shown before "Show more": a person in hundreds of groups should not fill the drawer. */
const CHIPS_SHOWN = 12;

interface RefItem {
  jid: string;
  name: string;
  community_name?: string | null;
  is_admin?: boolean;
}

/** Every group or community of the person, an admin's groups marked. */
function RefList({ title, refs }: Readonly<{ title: string; refs: readonly RefItem[] }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rest = refs.length - CHIPS_SHOWN;
  const shown = open ? refs : refs.slice(0, CHIPS_SHOWN);
  return (
    <Box>
      <Typography component="h3" variant="subtitle2" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      {refs.length === 0 ? <Typography variant="body2">{t('crmWaGen.common.none')}</Typography> : null}
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {shown.map((ref) => (
          <Chip
            key={ref.jid}
            size="small"
            variant="outlined"
            color={ref.is_admin ? 'primary' : 'default'}
            icon={ref.is_admin ? <AdminPanelSettingsIcon titleAccess={t('crmWaGen.common.groupAdmin')} /> : undefined}
            label={waGroupLabel(ref, t)}
          />
        ))}
      </Stack>
      {rest > 0 ? (
        <DuncitButton size="small" onClick={() => setOpen((value) => !value)}>
          {open ? t('crmWaGen.common.fewer') : t('crmWaGen.common.more', { vars: { count: rest } })}
        </DuncitButton>
      ) : null}
    </Box>
  );
}

function flagWords(t: Translate, contact: ContactDetail): string[] {
  return [
    contact.is_business ? t('crmWaGen.person.business') : t('crmWaGen.person.personal'),
    contact.is_my_contact ? t('crmWaGen.person.saved') : '',
    contact.is_blocked ? t('crmWaGen.person.blocked') : '',
    contact.admin_of > 0 ? t('crmWaGen.person.adminOf', { count: contact.admin_of }) : '',
  ].filter(Boolean);
}

const date = (iso: string | null | undefined): string => (iso ? formatDateTime(iso) : EM_DASH);

/** Label and value of every fact the gateway gave; a name shown elsewhere is still listed. */
function factRows(t: Translate, contact: ContactDetail): [string, ReactNode][] {
  return [
    [t('crmWaGen.users.colPhone'), waPhoneLabel(contact.phone, t('crmWa.common.hiddenNumber'))],
    [t('crmWaGen.person.savedName'), contact.name || EM_DASH],
    [t('crmWaGen.person.whatsappName'), contact.push_name || EM_DASH],
    [t('crmWaGen.person.shortName'), contact.short_name || EM_DASH],
    [t('crmWaGen.person.verifiedName'), contact.verified_name || EM_DASH],
    [t('crmWaGen.person.country'), contact.country || EM_DASH],
    [t('crmWaGen.person.flags'), flagWords(t, contact).join(', ')],
    [t('crmWaGen.person.messages'), contact.messages_count],
    [t('crmWaGen.person.lastMessage'), [contact.last_message_text, date(contact.last_message_at)].filter(Boolean).join(' · ')],
    [t('crmWaGen.person.account'), waPhoneLabel(contact.source_account, EM_DASH)],
    [t('crmWaGen.person.extracted'), date(contact.extracted_at)],
  ];
}

/** Everything WhatsApp showed about one person, with all their groups and communities. */
export default function PersonFacts({ contact }: Readonly<{ contact: ContactDetail }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Box>
        <Typography component="h3" variant="subtitle2" sx={{ mb: 0.5 }}>
          {t('crmWaGen.person.facts')}
        </Typography>
        <Stack spacing={0.75}>
          {factRows(t, contact).map(([label, value]) => (
            <InfoRow key={label} variant="inline" labelWidth={150} label={label} value={value} />
          ))}
        </Stack>
      </Box>
      <RefList title={t('crmWaGen.person.groups', { count: contact.groups.length })} refs={contact.groups} />
      <RefList title={t('crmWaGen.person.communities', { count: contact.communities.length })} refs={contact.communities} />
    </Stack>
  );
}
