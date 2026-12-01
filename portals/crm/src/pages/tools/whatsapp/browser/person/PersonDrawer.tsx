import { useQuery } from '@apollo/client/react';
import { Avatar, Divider, Stack, Typography } from '@mui/material';
import type { QueryWaProfilePictureArgs } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { waInitials, waPersonName, waPhoneLabel } from '@duncit/utils';
import DuncitUserBox from '../../../../../components/wa-shared/DuncitUserBox';
import WaConversation from '../../../../../components/wa-shared/WaConversation';
import { WA_PROFILE_PICTURE } from '../../../../../components/wa-shared/waOps.gql';
import { WA_CONTACT, type ContactDetail } from '../browser.gql';
import PersonFacts from './PersonFacts';
import PersonLead from './PersonLead';
import { useLeadOfPhone } from './useLeadOfPhone';

interface Props {
  /** The contact to show; the drawer is closed while null. */
  id: string | null;
  onClose: () => void;
  onAdded: () => void;
}

/** The picture WhatsApp shows now, read live; initials when there is none. */
function PersonPhoto({ phone, name }: Readonly<{ phone: string; name: string }>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ waProfilePicture: string | null }, QueryWaProfilePictureArgs>(WA_PROFILE_PICTURE, {
    variables: { phone },
    skip: !phone,
  });
  return (
    <Avatar src={data?.waProfilePicture ?? undefined} alt={t('crmWaGen.person.photo', { vars: { name } })} sx={{ width: 64, height: 64 }}>
      {waInitials(name)}
    </Avatar>
  );
}

function PersonBody({ contact, name, onAdded }: Readonly<{ contact: ContactDetail; name: string; onAdded: () => void }>) {
  const { t } = useTranslation();
  const lead = useLeadOfPhone(contact.phone, contact.is_lead);
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <PersonPhoto phone={contact.phone} name={name} />
        <Typography variant="body1" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
          {waPhoneLabel(contact.phone, t('crmWa.common.hiddenNumber'))}
        </Typography>
      </Stack>
      <PersonLead contact={contact} lead={lead} onAdded={onAdded} />
      <DuncitUserBox user={contact.duncit_user ?? null} />
      <PersonFacts contact={contact} />
      {contact.phone ? (
        <>
          <Divider />
          <Typography component="h3" variant="subtitle2">
            {t('crmWaGen.person.messagesTitle')}
          </Typography>
          <WaConversation phone={contact.phone} name={name} leadId={lead.lead?.id} blockedReason={lead.blockedReason} />
        </>
      ) : null}
    </Stack>
  );
}

/** One extracted person: who they are, whether they are a lead or on Duncit, and their messages. */
export default function PersonDrawer({ id, onClose, onAdded }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ waContact: ContactDetail | null }>(WA_CONTACT, {
    variables: { id },
    skip: !id,
    fetchPolicy: 'network-only',
  });
  const contact = data?.waContact;
  const hidden = t('crmWa.common.hiddenNumber');
  const name = contact ? waPersonName(contact, hidden) : '';
  const added = () => {
    onAdded();
    fireAndForget(refetch(), logs.portal.crm, 'PersonDrawer', 'refetch');
  };

  return (
    <DetailsDrawer open={id !== null} title={name || t('crmWaGen.person.facts')} closeLabel={t('crmWaGen.person.close')} onClose={onClose}>
      <QueryGuard loading={loading && !contact} error={contact ? undefined : error} notFound={id !== null && !contact} notFoundText={t('crmWaGen.person.notFound')} notFoundSeverity="warning">
        {() => (contact ? <PersonBody key={contact.id} contact={contact} name={name} onAdded={added} /> : null)}
      </QueryGuard>
    </DetailsDrawer>
  );
}
