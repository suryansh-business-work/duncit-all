import type { ReactNode } from 'react';
import { Link, Stack, Typography } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { STRATEGIC_TYPE_KEY, strategicPlaceText, strategicWebUrl } from '@duncit/utils';
import FactList, { type Fact } from '../FactList';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';
import { STRATEGIC_CONTACT } from '../queries';
import { CrmStatusChip } from '../StrategicChips';
import type { ContactDetails } from '../types';
import ContactRow from './ContactRow';

/** A portal's own call, WhatsApp and email buttons for a record. */
export type ContactActions = (details: ContactDetails) => ReactNode;

interface Props {
  /** Whose contacts to open; null closes the drawer. */
  entityId: string | null;
  onClose: () => void;
  actions?: ContactActions;
}

const web = (url: string) => (
  <Link href={url} target="_blank" rel="noopener noreferrer">
    {url}
  </Link>
);

function Details({ details, actions }: Readonly<{ details: ContactDetails; actions?: ContactActions }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { entity } = details;
  const website = strategicWebUrl(details.website);
  const instagram = strategicWebUrl(details.instagram_url);
  const booking = details.booking_links.map(strategicWebUrl).filter(Boolean);
  const facts: Fact[] = [
    { label: t('strategic.contact.address'), value: entity.address || strategicPlaceText(entity) || t('strategic.notKnown') },
    ...(website ? [{ label: t('strategic.contact.website'), value: web(website) }] : []),
    ...(instagram ? [{ label: t('strategic.contact.instagram'), value: web(instagram) }] : []),
    ...(booking.length > 0 ? [{ label: t('strategic.contact.booking'), value: <Stack>{booking.map((url) => <span key={url}>{web(url)}</span>)}</Stack> }] : []),
    { label: t('strategic.contact.verification'), value: <CrmStatusChip status={entity.crm_status} /> },
    ...(details.last_verified_at ? [{ label: t('strategic.contact.lastVerified'), value: formatDateTime(details.last_verified_at) }] : []),
  ];
  return (
    <Stack spacing={2}>
      {actions?.(details)}
      {details.contacts.length > 0 ? (
        <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {details.contacts.map((contact) => (
            <ContactRow key={[contact.source, contact.name, contact.phone, contact.email, contact.whatsapp].join('|')} contact={contact} />
          ))}
        </Stack>
      ) : (
        <Typography variant="body2">{t('strategic.contact.empty')}</Typography>
      )}
      <FactList facts={facts} />
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <LinkButton href={entity.crm_url} testId="strategic-contact-crm">
          {t('strategic.anchor.openCrm')}
        </LinkButton>
        <LinkButton href={instagram}>{t('strategic.contact.openInstagram')}</LinkButton>
        <LinkButton href={website}>{t('strategic.contact.openWebsite')}</LinkButton>
        <LinkButton href={entity.directions_url}>{t('strategic.contact.openMaps')}</LinkButton>
      </Stack>
      {actions ? null : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('strategic.contact.actionsHint')}
        </Typography>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('strategic.contact.audited')}
      </Typography>
    </Stack>
  );
}

/** Reads the contacts only once it is open: every read is written to the audit log. */
function OpenContact({ entityId, onClose, actions }: Readonly<{ entityId: string; onClose: () => void; actions?: ContactActions }>) {
  const { t } = useTranslation();
  // Contact details are kept out of the browser's cache.
  const { data, loading, error } = useQuery<{ strategicContact: ContactDetails }>(STRATEGIC_CONTACT, { variables: { id: entityId }, fetchPolicy: 'no-cache' });
  const details = data?.strategicContact;
  return (
    <DetailsDrawer
      open
      title={details?.entity.name ?? t('strategic.contact.title')}
      subtitle={details ? t(STRATEGIC_TYPE_KEY[details.entity.entity_type]) : undefined}
      closeLabel={t('strategic.close')}
      onClose={onClose}
    >
      <QueryGuard loading={loading} loadingLabel={t('strategic.contact.loading')} error={error}>
        {details ? <Details details={details} actions={actions} /> : null}
      </QueryGuard>
    </DetailsDrawer>
  );
}

export default function ContactDrawer({ entityId, onClose, actions }: Readonly<Props>) {
  return entityId ? <OpenContact key={entityId} entityId={entityId} onClose={onClose} actions={actions} /> : null;
}
